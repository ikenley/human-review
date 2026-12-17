import type { AwilixContainer } from "awilix";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import morgan from "morgan";
import type { ConfigOptions } from "../config/index.ts";
import type { ApiCradle } from "../container/Cradle.ts";
import exceptionMiddleware from "../middleware/exceptionMiddleware.ts";
import { notFound } from "../middleware/HttpException.ts";
import requestScopeMiddleware from "../middleware/requestScopeMiddleware.ts";
import type RouteService from "../routes/RouteService.ts";
import logger from "./logger.ts";

const getCorsOrigin = (config: ConfigOptions) => {
  const { baseDomain, app } = config;
  if (!baseDomain || app.env === "local") {
    return undefined;
  }
  const domainPattern = baseDomain.replace(/\./g, "\\.");
  return new RegExp(`${domainPattern}:?\\d*$`);
};

export default class ExpressLoader {
  protected routeService: RouteService;
  protected config: ConfigOptions;

  constructor({ routeService, config }: ApiCradle) {
    this.routeService = routeService;
    this.config = config;
  }

  /** Takes the root container so the request-scope middleware can create a
   *  child scope per request. */
  public load(app: express.Application, container: AwilixContainer<ApiCradle>) {
    const { config } = this;

    // Behind CloudFront and API Gateway: use the forwarded client IP in logs.
    app.enable("trust proxy");
    app.use(helmet());
    app.use(cors({ origin: getCorsOrigin(config) }));
    // Above the 350 KB review cap, so oversized reviews get the 413 from
    // ReviewService with a useful message rather than body-parser's.
    app.use(express.json({ limit: "512kb" }));

    app.use(
      morgan("combined", {
        stream: { write: (message) => logger.http(message.trim()) },
      }),
    );

    app.use(config.api.prefix, requestScopeMiddleware(container));
    app.use(config.api.prefix, this.routeService.registerRoutes());

    app.use((_req, _res, next) => {
      next(notFound());
    });
    app.use(exceptionMiddleware);
  }
}
