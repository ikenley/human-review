import {
  type DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  UpdateCommand,
} from "@aws-sdk/lib-dynamodb";
import type winston from "winston";
import type { ConfigOptions } from "../../config/index.ts";
import type { ApiCradle } from "../../container/Cradle.ts";
import type { Review, ReviewStatus } from "./Review.ts";

/** Days a resolved review is kept after expires_at before TTL deletes it. */
export const RETENTION_DAYS_AFTER_EXPIRY = 90;

/** The stored shape: `review_id` is the partition key `pk`, plus `ttl`. */
export type ReviewItem = Omit<Review, "review_id"> & {
  pk: string;
  ttl: number;
};

const isConditionalCheckFailed = (e: any) =>
  e?.name === "ConditionalCheckFailedException";

/** DynamoDB access for reviews. Single table, partition key only. */
export default class ReviewRepository {
  private logger: winston.Logger;
  protected config: ConfigOptions;
  protected dynamoDBDocumentClient: DynamoDBDocumentClient;

  constructor({ loggerProvider, config, dynamoDBDocumentClient }: ApiCradle) {
    this.config = config;
    this.dynamoDBDocumentClient = dynamoDBDocumentClient;
    this.logger = loggerProvider.provide("ReviewRepository");
  }

  /** Insert unless a review with this id exists.
   *  Returns the stored review and whether this call created it. */
  public async insertIfAbsent(
    review: Review,
  ): Promise<{ created: boolean; review: Review }> {
    try {
      await this.dynamoDBDocumentClient.send(
        new PutCommand({
          TableName: this.config.reviewTableName,
          Item: toItem(review),
          ConditionExpression: "attribute_not_exists(pk)",
        }),
      );
      return { created: true, review };
    } catch (e) {
      if (!isConditionalCheckFailed(e)) {
        throw e;
      }
      const existing = await this.getById(review.review_id);
      if (!existing) {
        // Possible only if the item was deleted between the two calls.
        throw new Error(`Review ${review.review_id} vanished during insert`);
      }
      this.logger.info("Duplicate create; returning existing review", {
        review_id: review.review_id,
      });
      return { created: false, review: existing };
    }
  }

  public async getById(reviewId: string): Promise<Review | null> {
    const response = await this.dynamoDBDocumentClient.send(
      new GetCommand({
        TableName: this.config.reviewTableName,
        Key: { pk: reviewId },
        ConsistentRead: true,
      }),
    );
    return response.Item ? fromItem(response.Item as ReviewItem) : null;
  }

  /** Move a PENDING review to ERROR. Returns false if it was no longer PENDING. */
  public async markError(reviewId: string, errorDetail: string) {
    return this.transitionFromPending(reviewId, "ERROR", {
      error_detail: errorDetail,
    });
  }

  /**
   * Conditional status change out of PENDING. This is the guard that makes
   * double-confirm and confirm-vs-expire races safe: exactly one writer wins.
   */
  public async transitionFromPending(
    reviewId: string,
    status: Exclude<ReviewStatus, "PENDING">,
    fields: Partial<Omit<Review, "review_id" | "status">> = {},
  ): Promise<boolean> {
    const values: Record<string, unknown> = {
      ...fields,
      status,
      updated_on: new Date().toISOString(),
    };
    const names: Record<string, string> = {};
    const attributeValues: Record<string, unknown> = { ":pending": "PENDING" };
    const sets = Object.entries(values).map(([key, value], i) => {
      names[`#f${i}`] = key;
      attributeValues[`:v${i}`] = value;
      return `#f${i} = :v${i}`;
    });
    names["#status"] = "status";

    try {
      await this.dynamoDBDocumentClient.send(
        new UpdateCommand({
          TableName: this.config.reviewTableName,
          Key: { pk: reviewId },
          UpdateExpression: `SET ${sets.join(", ")}`,
          ConditionExpression: "#status = :pending",
          ExpressionAttributeNames: names,
          ExpressionAttributeValues: attributeValues,
        }),
      );
      return true;
    } catch (e) {
      if (isConditionalCheckFailed(e)) {
        return false;
      }
      throw e;
    }
  }
}

export const toItem = (review: Review): ReviewItem => {
  const { review_id, ...rest } = review;
  const expiresAtSeconds = Math.floor(Date.parse(review.expires_at) / 1000);
  return {
    ...rest,
    pk: review_id,
    ttl: expiresAtSeconds + RETENTION_DAYS_AFTER_EXPIRY * 24 * 60 * 60,
  };
};

export const fromItem = (item: ReviewItem): Review => {
  const { pk, ttl: _ttl, ...rest } = item;
  return { ...rest, review_id: pk };
};
