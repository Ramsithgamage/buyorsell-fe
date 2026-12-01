import { ExternalLink, Package } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Notification } from "@/hooks/use-notifications";

interface NotificationActionsProps {
  notification: Pick<Notification, "adId" | "adSlug" | "orderId">;
  onViewAd: (e: React.MouseEvent) => void;
  onViewOrder: (e: React.MouseEvent) => void;
}

/** Two compact inline actions shown when a notification row is expanded. */
export function NotificationActions({
  notification,
  onViewAd,
  onViewOrder,
}: NotificationActionsProps) {
  const hasAd = notification.adId !== null || notification.adSlug !== null;
  const hasOrder = notification.orderId !== null;
  if (!hasAd && !hasOrder) return null;

  return (
    <div className="mt-2 flex flex-wrap items-center gap-2">
      {hasAd && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-7 gap-1 px-2 text-xs"
          onClick={onViewAd}
        >
          <ExternalLink className="h-3 w-3" />
          View Advertisement
        </Button>
      )}
      {hasOrder && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-7 gap-1 px-2 text-xs"
          onClick={onViewOrder}
        >
          <Package className="h-3 w-3" />
          View Order
        </Button>
      )}
    </div>
  );
}
