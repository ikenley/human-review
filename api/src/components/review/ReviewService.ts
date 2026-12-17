import type winston from "winston";
import type { Principal } from "../../auth/Principal.ts";
import type { AccessConfig } from "../../config/AccessConfig.ts";
import type { ApiCradle } from "../../container/Cradle.ts";
import HttpException, {
  badRequest,
  notFound,
} from "../../middleware/HttpException.ts";
import type ExpiryScheduler from "./ExpiryScheduler.ts";
import type NotificationService from "./NotificationService.ts";
import {
  API_VERSION,
  type CreateReviewResponse,
  type PublicReview,
  type Review,
  toPublicReview,
} from "./Review.ts";
import type ReviewRepository from "./ReviewRepository.ts";
import type ReviewValidator from "./ReviewValidator.ts";
import { buildReviewId } from "./reviewId.ts";

const DAY_MS = 24 * 60 * 60 * 1000;
export const DEFAULT_EXPIRY_MS = 7 * DAY_MS;
/** Matches the longest a Step Functions Standard execution can run. */
export const MAX_EXPIRY_MS = 365 * DAY_MS;
/** Stay comfortably under DynamoDB's 400 KB item limit. */
export const MAX_ITEM_BYTES = 350 * 1024;

export type CreateReviewResult = {
  created: boolean;
  body: CreateReviewResponse;
};

export default class ReviewService {
  private logger: winston.Logger;
  protected accessConfig: AccessConfig;
  protected reviewRepository: ReviewRepository;
  protected reviewValidator: ReviewValidator;
  protected notificationService: NotificationService;
  protected expiryScheduler: ExpiryScheduler;

  constructor({
    loggerProvider,
    accessConfig,
    reviewRepository,
    reviewValidator,
    notificationService,
    expiryScheduler,
  }: ApiCradle) {
    this.accessConfig = accessConfig;
    this.reviewRepository = reviewRepository;
    this.reviewValidator = reviewValidator;
    this.notificationService = notificationService;
    this.expiryScheduler = expiryScheduler;
    this.logger = loggerProvider.provide("ReviewService");
  }

  /**
   * Create a review, schedule its expiry and email the reviewers.
   *
   * Idempotent per (principal, idempotency_key): a duplicate returns the
   * existing review without repeating side effects. If a side effect fails
   * after the insert, the review is marked ERROR (so it can't be confirmed
   * without its expiry or with nobody notified) and the call fails with 502.
   */
  public async create(
    body: unknown,
    principal: Principal,
  ): Promise<CreateReviewResult> {
    const request = this.reviewValidator.parseCreateRequest(body);

    const notify = request.notify.map((e) => e.toLowerCase());
    const notAllowed = notify.filter(
      (e) => !this.accessConfig.allowed_human_emails.includes(e),
    );
    if (notAllowed.length > 0) {
      throw badRequest("notify contains addresses that are not allowlisted", {
        errors: notAllowed.map((e) => ({ path: "/notify", message: e })),
      });
    }

    const now = new Date();
    const expiresAt = this.resolveExpiresAt(now, request.expires_at);
    const nowIso = now.toISOString();

    const review: Review = {
      review_id: buildReviewId(principal.id, request.idempotency_key),
      api_version: API_VERSION,
      schema_version: request.schema_version,
      task_type: request.task_type,
      status: "PENDING",
      created_on: nowIso,
      updated_on: nowIso,
      expires_at: expiresAt.toISOString(),
      idempotency_key: request.idempotency_key,
      source_principal_id: principal.id,
      notify,
      title: request.title,
      description: request.description,
      payload: request.payload,
      response_schema: request.response_schema,
      ui_schema: request.ui_schema,
      context: request.context ?? { type: "NONE" },
    };

    const size = Buffer.byteLength(JSON.stringify(review), "utf8");
    if (size > MAX_ITEM_BYTES) {
      throw new HttpException(413, "Review is too large", {
        bytes: size,
        max_bytes: MAX_ITEM_BYTES,
      });
    }

    const result = await this.reviewRepository.insertIfAbsent(review);
    const stored = result.review;

    if (result.created) {
      this.logger.info("Review created", {
        event: "review_created",
        review_id: stored.review_id,
        task_type: stored.task_type,
        source_principal_id: stored.source_principal_id,
      });
      await this.runCreateSideEffects(stored);
    }

    return {
      created: result.created,
      body: {
        review_id: stored.review_id,
        status: stored.status,
        url: this.notificationService.reviewUrl(stored.review_id),
      },
    };
  }

  /** Load a review for display or polling. Never includes `context`. */
  public async get(reviewId: string): Promise<PublicReview> {
    const review = await this.reviewRepository.getById(reviewId);
    if (!review) {
      throw notFound("Review not found");
    }
    return toPublicReview(review);
  }

  private resolveExpiresAt(now: Date, requested?: string) {
    if (requested === undefined) {
      return new Date(now.getTime() + DEFAULT_EXPIRY_MS);
    }
    const expiresAt = new Date(requested);
    const deltaMs = expiresAt.getTime() - now.getTime();
    if (deltaMs <= 0) {
      throw badRequest("expires_at must be in the future");
    }
    if (deltaMs > MAX_EXPIRY_MS) {
      throw badRequest("expires_at must be at most 1 year from now");
    }
    return expiresAt;
  }

  private async runCreateSideEffects(review: Review) {
    try {
      await this.expiryScheduler.scheduleExpiry(review);
      await this.notificationService.notifyReviewers(review);
    } catch (e: any) {
      const detail = `Create side effect failed: ${e?.name ?? "Error"}: ${e?.message ?? e}`;
      // Logged at error level with a stable event name for the CloudWatch alarm.
      this.logger.error("Review moved to ERROR", {
        event: "review_error",
        review_id: review.review_id,
        error_detail: detail,
      });
      await this.reviewRepository.markError(review.review_id, detail);
      throw new HttpException(
        502,
        "Review was created but scheduling or notification failed",
        { review_id: review.review_id, status: "ERROR" },
      );
    }
  }
}
