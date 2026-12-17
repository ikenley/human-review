import { type SESClient, SendEmailCommand } from "@aws-sdk/client-ses";
import type winston from "winston";
import { type ConfigOptions, isLocal } from "../../config/index.ts";
import type { ApiCradle } from "../../container/Cradle.ts";
import type { Review } from "./Review.ts";

/** Emails reviewers a link to the review. Plain text only: title and
 *  description are caller-supplied, and the payload is never included. */
export default class NotificationService {
  private logger: winston.Logger;
  protected config: ConfigOptions;
  protected sesClient: SESClient;

  constructor({ loggerProvider, config, sesClient }: ApiCradle) {
    this.config = config;
    this.sesClient = sesClient;
    this.logger = loggerProvider.provide("NotificationService");
  }

  public reviewUrl(reviewId: string) {
    return `${this.config.publicBaseUrl}/review/${encodeURIComponent(reviewId)}`;
  }

  /** One email per recipient, so addresses aren't disclosed to each other. */
  public async notifyReviewers(review: Review) {
    const url = this.reviewUrl(review.review_id);
    // Collapse line breaks: a subject is a single header line.
    const subject = `Review requested: ${review.title}`
      .replace(/[\r\n]+/g, " ")
      .slice(0, 200);
    const body = [
      review.title,
      "",
      review.description,
      "",
      `Review it here: ${url}`,
      "",
      `This review expires at ${review.expires_at}.`,
    ].join("\n");

    for (const to of review.notify) {
      if (isLocal(this.config)) {
        this.logger.info("Local mode: email not sent", { to, subject, url });
        continue;
      }
      await this.sesClient.send(
        new SendEmailCommand({
          Source: this.config.fromEmailAddress,
          Destination: { ToAddresses: [to] },
          Message: {
            Subject: { Data: subject, Charset: "UTF-8" },
            Body: { Text: { Data: body, Charset: "UTF-8" } },
          },
        }),
      );
      this.logger.info("Review notification sent", {
        review_id: review.review_id,
        to,
      });
    }
  }
}
