import { GetCommand, PutCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";

const conditionalCheckFailed = () => {
  const err = new Error("The conditional request failed");
  err.name = "ConditionalCheckFailedException";
  return err;
};

/**
 * In-memory stand-in for DynamoDBDocumentClient. Supports exactly the
 * expressions ReviewRepository writes, and throws on anything else so a new
 * query shape can't silently pass.
 */
export class FakeDynamoDb {
  public items = new Map<string, Record<string, any>>();

  public reset() {
    this.items.clear();
  }

  public async send(command: unknown) {
    if (command instanceof PutCommand) {
      const { Item, ConditionExpression } = command.input;
      const item = structuredClone(Item) as Record<string, any>;
      // Mirror removeUndefinedValues: undefined attributes aren't stored.
      for (const key of Object.keys(item)) {
        if (item[key] === undefined) delete item[key];
      }
      if (ConditionExpression === "attribute_not_exists(pk)") {
        if (this.items.has(item.pk)) throw conditionalCheckFailed();
      } else if (ConditionExpression) {
        throw new Error(
          `FakeDynamoDb: unsupported condition ${ConditionExpression}`,
        );
      }
      this.items.set(item.pk, item);
      return {};
    }

    if (command instanceof GetCommand) {
      const item = this.items.get(command.input.Key?.pk);
      return { Item: item ? structuredClone(item) : undefined };
    }

    if (command instanceof UpdateCommand) {
      const {
        Key,
        UpdateExpression = "",
        ConditionExpression,
        ExpressionAttributeNames = {},
        ExpressionAttributeValues = {},
      } = command.input;
      const item = this.items.get(Key?.pk);

      if (ConditionExpression === "#status = :pending") {
        if (
          !item ||
          item[ExpressionAttributeNames["#status"]] !==
            ExpressionAttributeValues[":pending"]
        ) {
          throw conditionalCheckFailed();
        }
      } else if (ConditionExpression) {
        throw new Error(
          `FakeDynamoDb: unsupported condition ${ConditionExpression}`,
        );
      }
      if (!item) throw new Error("FakeDynamoDb: update of missing item");

      const match = UpdateExpression.match(/^SET (.+)$/);
      if (!match)
        throw new Error(`FakeDynamoDb: unsupported update ${UpdateExpression}`);
      for (const assignment of match[1].split(",")) {
        const [name, value] = assignment.trim().split(/\s*=\s*/);
        item[ExpressionAttributeNames[name]] = ExpressionAttributeValues[value];
      }
      return {};
    }

    throw new Error(
      `FakeDynamoDb: unsupported command ${(command as any)?.constructor?.name}`,
    );
  }
}

/** Records every command input; `failWith` makes the next sends throw. */
export class RecordingClient {
  public sent: any[] = [];
  public failWith: Error | null = null;

  public reset() {
    this.sent = [];
    this.failWith = null;
  }

  public async send(command: { input: unknown }) {
    if (this.failWith) throw this.failWith;
    this.sent.push(command.input);
    return {};
  }
}
