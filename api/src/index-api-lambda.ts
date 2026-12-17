import { SSMClient } from "@aws-sdk/client-ssm";
import { configure as serverlessExpress } from "@vendia/serverless-express";
import type { APIGatewayProxyEventV2, Context } from "aws-lambda";
import express from "express";
import { loadAccessConfigFromSsm } from "./config/AccessConfig.ts";
import { requireEnv } from "./config/env.ts";
import buildApiContainer from "./container/buildApiContainer.ts";

type Handler = ReturnType<typeof serverlessExpress<APIGatewayProxyEventV2>>;

/** Built once per cold start. A changed SSM config takes effect on the next
 *  cold start (a deploy forces one). */
let instance: Promise<Handler> | null = null;

const setup = async (): Promise<Handler> => {
  const accessConfig = await loadAccessConfigFromSsm(
    new SSMClient(),
    requireEnv("CONFIG_SSM_PARAM_NAME"),
  );

  const app = express();
  const container = buildApiContainer(accessConfig);
  container.cradle.expressLoader.load(app, container);

  return serverlessExpress<APIGatewayProxyEventV2>({ app });
};

/** Lambda entrypoint: CloudFront -> API Gateway (HTTP API) -> Express. */
export const handler = async (
  event: APIGatewayProxyEventV2,
  context: Context,
) => {
  if (!instance) {
    // Drop a failed setup so the next invocation retries instead of
    // replaying the same rejection for the life of the instance.
    instance = setup().catch((e) => {
      instance = null;
      throw e;
    });
  }
  // serverless-express ignores the callback when the handler is awaited.
  return (await instance)(event, context, () => undefined);
};

export default handler;
