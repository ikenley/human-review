import { Router } from "express";
import type ReviewController from "../components/review/ReviewController.ts";
import type StatusController from "../components/status/StatusController.ts";
import type { ApiCradle } from "../container/Cradle.ts";

export default class RouteService {
  protected reviewController: ReviewController;
  protected statusController: StatusController;

  constructor({ reviewController, statusController }: ApiCradle) {
    this.reviewController = reviewController;
    this.statusController = statusController;
  }

  public registerRoutes() {
    const app = Router();

    this.statusController.registerRoutes(app);
    this.reviewController.registerRoutes(app);

    return app;
  }
}
