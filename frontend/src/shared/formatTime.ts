/** Local date and time, e.g. "Dec 20, 2026, 3:04 PM". */
export const formatTime = (iso: string | undefined) =>
  iso
    ? new Date(iso).toLocaleString(undefined, {
        dateStyle: "medium",
        timeStyle: "short",
      })
    : "an unknown time";
