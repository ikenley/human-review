import express from "express";
import { loadAccessConfigFromFile } from "./config/AccessConfig.ts";
import { requireEnv } from "./config/env.ts";
import { getConfigOptions } from "./config/index.ts";
import buildApiContainer from "./container/buildApiContainer.ts";
import Logger from "./loaders/logger.ts";

/** Local development entrypoint. Access config comes from a JSON file
 *  (see config.local.example.json) instead of SSM. */
async function startServer() {
  const config = getConfigOptions();
  const accessConfig = await loadAccessConfigFromFile(
    requireEnv("HUMAN_REVIEW_CONFIG_FILE"),
  );

  const app = express();
  const container = buildApiContainer(accessConfig);
  container.cradle.expressLoader.load(app, container);

  app
    .listen(config.port, () => {
      Logger.info(`human-review-api listening on port ${config.port}`);
    })
    .on("error", (err) => {
      Logger.error(err);
      process.exit(1);
    });
}

startServer();
