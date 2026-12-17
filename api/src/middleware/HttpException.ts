/** An error that maps to a non-500 HTTP response.
 *  `details` is merged into the JSON body, e.g. validation errors or the
 *  current state of a review that has already been decided. */
export default class HttpException extends Error {
  status: number;
  details?: Record<string, unknown>;

  constructor(
    status: number,
    message: string,
    details?: Record<string, unknown>,
  ) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

export const badRequest = (
  message: string,
  details?: Record<string, unknown>,
) => new HttpException(400, message, details);
export const unauthorized = () => new HttpException(401, "Unauthorized");
export const forbidden = () => new HttpException(403, "Forbidden");
export const notFound = (message = "Not Found") =>
  new HttpException(404, message);
