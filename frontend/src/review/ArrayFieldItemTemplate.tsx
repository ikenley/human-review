import { Templates } from "@rjsf/mui";
import type { ArrayFieldItemTemplateProps, UiSchema } from "@rjsf/utils";

const DefaultArrayFieldItemTemplate = Templates.ArrayFieldItemTemplate;
// Typed as optional (Templates is a Partial); fail at load, not mid-render.
if (!DefaultArrayFieldItemTemplate) {
  throw new Error("@rjsf/mui no longer exports ArrayFieldItemTemplate");
}

/**
 * @rjsf/mui sizes every array item at 8–11.25 of 12 grid columns to leave room
 * for the move/remove toolbar, even when there is no toolbar
 * (`addable`/`orderable`/`removable` all false). On a phone that is 8/12, so
 * the inputs are two-thirds width next to empty space. Without a toolbar, let
 * the item span the row. A size the review's ui_schema sets on the array's
 * `items` (ui:options.mui.rjsfSlotProps.arrayItemGridItem) still wins.
 */
const ArrayFieldItemTemplate = (props: ArrayFieldItemTemplateProps) => {
  if (props.hasToolbar) {
    return <DefaultArrayFieldItemTemplate {...props} />;
  }

  const uiSchema: UiSchema = props.uiSchema ?? {};
  const options = uiSchema["ui:options"] ?? {};
  const mui = (options.mui ?? {}) as Record<string, any>;
  const slotProps = mui.rjsfSlotProps ?? {};

  return (
    <DefaultArrayFieldItemTemplate
      {...props}
      uiSchema={{
        ...uiSchema,
        "ui:options": {
          ...options,
          mui: {
            ...mui,
            rjsfSlotProps: {
              ...slotProps,
              arrayItemGridItem: { size: 12, ...slotProps.arrayItemGridItem },
            },
          },
        },
      }}
    />
  );
};

export default ArrayFieldItemTemplate;
