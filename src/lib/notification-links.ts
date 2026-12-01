import type { NotificationType } from "@/hooks/use-notifications";

export interface OrderDestination {
  tab: "orders" | "purchase-history";
  subTab: string;
}

/**
 * Maps a notification type to the dashboard tab/sub-tab that shows the order.
 * ORDER_PLACED / ORDER_CANCELLED are received by the seller (Orders tab);
 * ORDER_SHIPPED / ORDER_DELIVERED are received by the buyer (Purchase History).
 */
export function getOrderDestination(type: NotificationType): OrderDestination {
  switch (type) {
    case "ORDER_PLACED":
      return { tab: "orders", subTab: "pending" };
    case "ORDER_CANCELLED":
      return { tab: "orders", subTab: "cancelled" };
    case "ORDER_SHIPPED":
    case "ORDER_DELIVERED":
    default:
      return { tab: "purchase-history", subTab: "active" };
  }
}
