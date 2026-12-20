import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Check,
  Clock,
  Gavel,
  RefreshCw,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import {
  type AcceptBidResponse,
  type BidStatus,
  type BiddingStatus,
  type BiddingSummary,
  type PaginatedSellerBids,
  type SellerBid,
  biddingStatusLabel,
  formatLkr,
  formatStaticDateTime,
} from "@/lib/bidding";
import { DataTable, type Column } from "@/components/dashboard/data-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

interface SellerAdBidsDialogProps {
  ad: { id: number; title: string } | null;
  onClose: () => void;
}

function biddingBadgeClass(status: BiddingStatus): string {
  switch (status) {
    case "OPEN":
      return "border-brand/30 bg-brand/10 text-brand";
    case "ENDED":
      return "border-amber-400/40 bg-amber-400/10 text-amber-700 dark:text-amber-400";
    case "ACCEPTED":
      return "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400";
    case "CLOSED":
      return "border-border bg-muted text-muted-foreground";
  }
}

function bidStatusBadge(status: BidStatus) {
  switch (status) {
    case "PENDING":
      return (
        <Badge
          variant="outline"
          className="border-amber-400/40 bg-amber-400/10 text-amber-700 dark:text-amber-400"
        >
          Pending
        </Badge>
      );
    case "ACCEPTED":
      return (
        <Badge
          variant="outline"
          className="border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
        >
          Accepted
        </Badge>
      );
    case "REJECTED":
      return (
        <Badge
          variant="outline"
          className="border-destructive/30 bg-destructive/10 text-destructive"
        >
          Rejected
        </Badge>
      );
    case "OUTDATED":
      return (
        <Badge variant="outline" className="text-muted-foreground">
          Outdated
        </Badge>
      );
    case "WITHDRAWN":
      return (
        <Badge variant="outline" className="text-muted-foreground">
          Withdrawn
        </Badge>
      );
    case "EXPIRED":
      return (
        <Badge variant="outline" className="text-muted-foreground">
          Expired
        </Badge>
      );
  }
}

export function SellerAdBidsDialog({ ad, onClose }: SellerAdBidsDialogProps) {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [bidToAccept, setBidToAccept] = useState<SellerBid | null>(null);
  const [confirmCloseOpen, setConfirmCloseOpen] = useState(false);

  const adId = ad?.id ?? null;

  useEffect(() => {
    setPage(1);
    setBidToAccept(null);
    setConfirmCloseOpen(false);
  }, [adId]);

  const {
    data: summary,
    isLoading: summaryLoading,
    error: summaryError,
    isFetching: summaryFetching,
    refetch: refetchSummary,
  } = useQuery<BiddingSummary>({
    queryKey: ["bidding", adId],
    queryFn: () => api(`/advertisements/${adId}/bidding`),
    enabled: adId !== null,
    staleTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: "always",
    retry: false,
  });

  const notEnabled =
    (summaryError as (Error & { status?: number }) | null)?.status === 404;

  const {
    data: bidsPage,
    isLoading: bidsLoading,
    isFetching: bidsFetching,
    refetch: refetchBids,
  } = useQuery<PaginatedSellerBids>({
    queryKey: ["ad-bids", adId, page],
    queryFn: () => api(`/advertisements/${adId}/bids?page=${page}&limit=10`),
    enabled: adId !== null && Boolean(summary),
    staleTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: "always",
  });

  const refreshAll = () => {
    refetchSummary();
    refetchBids();
  };

  const acceptMutation = useMutation({
    mutationFn: (bidId: number) =>
      api(`/bids/${bidId}/accept`, {
        method: "PATCH",
      }) as Promise<AcceptBidResponse>,
    onSuccess: (res) => {
      toast.success(`Bid accepted! Order #${res.orderId} has been created.`);
      setBidToAccept(null);
      queryClient.invalidateQueries({ queryKey: ["orders-received"] });
      queryClient.invalidateQueries({ queryKey: ["advertisement"] });
      queryClient.invalidateQueries({ queryKey: ["listings"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-my-ads"] });
    },
    onError: (err: Error) => {
      toast.error(err.message || "Failed to accept bid.");
      setBidToAccept(null);
    },
    onSettled: () => {
      refreshAll();
    },
  });

  const closeBiddingMutation = useMutation({
    mutationFn: () =>
      api(`/advertisements/${adId}/bidding/close`, {
        method: "PATCH",
      }) as Promise<BiddingSummary>,
    onSuccess: () => {
      toast.success("Bidding closed. All pending bids have been rejected.");
      setConfirmCloseOpen(false);
      queryClient.invalidateQueries({ queryKey: ["advertisement"] });
      queryClient.invalidateQueries({ queryKey: ["listings"] });
    },
    onError: (err: Error) => {
      toast.error(err.message || "Failed to close bidding.");
      setConfirmCloseOpen(false);
    },
    onSettled: () => {
      refreshAll();
    },
  });

  const canDecide =
    summary?.status === "OPEN" || summary?.status === "ENDED";

  const columns: Column<Record<string, unknown>>[] = [
    {
      key: "buyer",
      label: "Bidder",
      render: (row) => {
        const buyer = row.buyer as SellerBid["buyer"];
        return buyer ? (
          <span className="font-medium text-sm">
            {buyer.firstName} {buyer.lastName}
          </span>
        ) : (
          <span className="text-xs text-muted-foreground">—</span>
        );
      },
    },
    {
      key: "amount",
      label: "Bid (LKR)",
      render: (row) => {
        const amt = String(row.amount);
        const isTopPending =
          row.status === "PENDING" && summary?.highestAmount === amt;
        return (
          <div className="flex items-center gap-2">
            <span className="font-semibold tabular-nums">
              {formatLkr(amt)}
            </span>
            {isTopPending && (
              <Badge
                variant="outline"
                className="border-brand/30 bg-brand/10 text-brand text-[10px] px-1.5 py-0 h-4"
              >
                Highest
              </Badge>
            )}
          </div>
        );
      },
    },
    {
      key: "status",
      label: "Status",
      render: (row) => bidStatusBadge(row.status as BidStatus),
    },
    {
      key: "message",
      label: "Message",
      render: (row) =>
        row.message ? (
          <span className="text-xs text-muted-foreground line-clamp-2 max-w-[200px]">
            {String(row.message)}
          </span>
        ) : (
          <span className="text-xs text-muted-foreground">—</span>
        ),
    },
    {
      key: "createdAt",
      label: "Placed On",
      render: (row) => (
        <span className="text-xs text-muted-foreground">
          {formatStaticDateTime(String(row.createdAt))}
        </span>
      ),
    },
    {
      key: "actions",
      label: "",
      render: (row) => {
        const bid = row as unknown as SellerBid;
        if (bid.status !== "PENDING" || !canDecide) return null;
        return (
          <Button
            size="sm"
            className="h-7 gap-1 bg-brand text-brand-foreground hover:bg-brand/90 text-xs"
            disabled={acceptMutation.isPending}
            onClick={() => setBidToAccept(bid)}
          >
            <Check className="h-3.5 w-3.5" />
            Accept
          </Button>
        );
      },
    },
  ];

  const acceptBidderName = bidToAccept?.buyer
    ? `${bidToAccept.buyer.firstName} ${bidToAccept.buyer.lastName}`
    : "this bidder";

  return (
    <>
      <Dialog open={ad !== null} onOpenChange={(open) => !open && onClose()}>
        <DialogContent className="max-w-4xl w-[95vw] max-h-[88vh] overflow-y-auto">
          <DialogHeader>
            <div className="flex items-start justify-between gap-3 pr-6">
              <div>
                <DialogTitle className="flex items-center gap-2">
                  <Gavel className="h-5 w-5 text-brand shrink-0" />
                  <span className="line-clamp-1">Bids — {ad?.title}</span>
                </DialogTitle>
                <DialogDescription className="mt-1">
                  Review incoming bids, accept a pending bid to create an order, or close bidding.
                </DialogDescription>
              </div>
              {summary && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 gap-1.5 shrink-0"
                  disabled={summaryFetching || bidsFetching}
                  onClick={refreshAll}
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${
                      summaryFetching || bidsFetching ? "animate-spin" : ""
                    }`}
                  />
                  Refresh
                </Button>
              )}
            </div>
          </DialogHeader>

          {summaryLoading ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              Loading bidding details…
            </div>
          ) : notEnabled ? (
            <div className="rounded-xl border border-dashed p-10 text-center space-y-2">
              <p className="font-medium text-sm">
                Bidding is not enabled on this advertisement.
              </p>
              <p className="text-xs text-muted-foreground">
                Open the listing and click "Edit Details" to enable minimum-price bidding.
              </p>
            </div>
          ) : summaryError || !summary ? (
            <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-6 text-center text-sm text-destructive">
              {(summaryError as Error | null)?.message ||
                "Failed to load bidding information."}
            </div>
          ) : (
            <div className="space-y-4">
              {summary.status === "ENDED" && (
                <div className="flex items-center gap-2.5 rounded-lg border border-amber-400/40 bg-amber-400/10 px-4 py-3 text-sm text-amber-800 dark:text-amber-300">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>
                    Ended — decide by{" "}
                    <span className="font-semibold">
                      {summary.decisionEndsAt
                        ? formatStaticDateTime(summary.decisionEndsAt)
                        : "the decision deadline"}
                    </span>
                  </span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-muted/30 p-3.5">
                <div className="flex flex-wrap items-center gap-4 text-sm">
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-muted-foreground">Status:</span>
                    <Badge
                      variant="outline"
                      className={biddingBadgeClass(summary.status)}
                    >
                      {biddingStatusLabel(summary.status)}
                    </Badge>
                  </div>
                  <div>
                    <span className="text-xs text-muted-foreground">Min Bid: </span>
                    <span className="font-semibold tabular-nums">
                      {summary.minPrice
                        ? `LKR ${formatLkr(summary.minPrice)}`
                        : "No minimum"}
                    </span>
                  </div>
                  <div>
                    <span className="text-xs text-muted-foreground">Bid Gap: </span>
                    <span className="font-semibold tabular-nums">
                      LKR {formatLkr(summary.minIncrement ?? "1.00")}
                    </span>
                  </div>
                  <div>
                    <span className="text-xs text-muted-foreground">Highest Pending: </span>
                    <span className="font-semibold tabular-nums">
                      {summary.highestAmount
                        ? `LKR ${formatLkr(summary.highestAmount)}`
                        : "—"}
                    </span>
                  </div>
                  <div>
                    <span className="text-xs text-muted-foreground">Pending Bids: </span>
                    <span className="font-semibold tabular-nums">
                      {summary.bidCount}
                    </span>
                  </div>
                  {summary.expiresAt && (
                    <div className="flex items-center gap-1 text-xs text-muted-foreground">
                      <Clock className="h-3.5 w-3.5" />
                      <span>
                        {summary.status === "OPEN" ? "Expires" : "Expired"}{" "}
                        {formatStaticDateTime(summary.expiresAt)}
                      </span>
                    </div>
                  )}
                </div>

                {canDecide && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-8 gap-1.5 border-destructive/30 text-destructive hover:bg-destructive/10"
                    disabled={closeBiddingMutation.isPending}
                    onClick={() => setConfirmCloseOpen(true)}
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    Close bidding
                  </Button>
                )}
              </div>

              <DataTable
                columns={columns}
                data={
                  (bidsPage?.data as unknown as Record<string, unknown>[]) ?? []
                }
                meta={bidsPage?.meta}
                onPageChange={setPage}
                isLoading={bidsLoading}
                emptyMessage="No bids have been placed on this advertisement yet."
              />
            </div>
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={bidToAccept !== null}
        onOpenChange={(open) => !open && setBidToAccept(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Accept this bid?</AlertDialogTitle>
            <AlertDialogDescription>
              {bidToAccept && (
                <>
                  You are accepting a bid of{" "}
                  <span className="font-semibold text-foreground">
                    LKR {formatLkr(bidToAccept.amount)}
                  </span>{" "}
                  from{" "}
                  <span className="font-semibold text-foreground">
                    {acceptBidderName}
                  </span>
                  . All other pending bids will be rejected, this listing will be
                  marked as Sold, and an order will be created at this agreed price.
                </>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={acceptMutation.isPending}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              className="bg-brand text-brand-foreground hover:bg-brand/90"
              disabled={acceptMutation.isPending}
              onClick={(e) => {
                e.preventDefault();
                if (bidToAccept) {
                  acceptMutation.mutate(bidToAccept.id);
                }
              }}
            >
              {acceptMutation.isPending ? "Accepting…" : "Confirm Accept"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={confirmCloseOpen} onOpenChange={setConfirmCloseOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Close bidding?</AlertDialogTitle>
            <AlertDialogDescription>
              Closing bidding will reject all pending bids without creating an order.
              This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={closeBiddingMutation.isPending}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={closeBiddingMutation.isPending}
              onClick={(e) => {
                e.preventDefault();
                closeBiddingMutation.mutate();
              }}
            >
              {closeBiddingMutation.isPending ? "Closing…" : "Close Bidding"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
