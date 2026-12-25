import { Button } from "@/components/ui/button";

/** Puts the join QR on the TV for late players, or takes it off again. */
export function JoinQr({
  showing,
  disabled,
  onToggle,
}: {
  showing: boolean;
  disabled: boolean;
  onToggle: () => void;
}) {
  return (
    <Button variant="secondary" size="sm" disabled={disabled} onClick={onToggle}>
      {showing ? "Hide join QR" : "Show join QR"}
    </Button>
  );
}
