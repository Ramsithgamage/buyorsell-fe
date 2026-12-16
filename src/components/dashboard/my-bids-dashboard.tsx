import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { ExternalLink, Gavel, RefreshCw, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import {
  type BidStatus,
  type BiddingStatus,
  type MyBid,
  type PaginatedMyBids,
  biddingStatusLabel,
  formatLkr,
  formatStaticDateTime,
} from "@/lib/bidding";
import { DataTable, type Column } from "@/components/dashboard/data-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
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

const MY_BIDS_TABS = [
  { value: "all", label: "All", status: undefined },
  { value: "pending", label: "Pending", status: "PENDING" as BidStatus },
  { value: "accepted", label: "Accepted", status: "ACCEPTED" as BidStatus },
  { value: "outdated", label: "Outdated", status: "OUTDATED" as BidStatus },
  { value: "rejected", label: "Rejected", status: "REJECTED" as BidStatus },
  { value: "withdrawn", label: "Withdrawn", status: "WITHDRAWN" as BidStatus },
  { value: "expired", label: "Expired", status: "EXPIRED" as BidStatus },
] as const;

type MyBidsSubTab = (typeof MY_BIDS_TABS)[number]["value"];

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

function biddingBadge(status: BiddingStatus) {
  const styles: Record<BiddingStatus, string> = {
    OPEN: "border-brand/30 bg-brand/10 text-brand",
    ENDED: "border-amber-400/40 bg-amber-400/10 text-amber-700 dark:text-amber-400",
    ACCEPTED:
      "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
    CLOSED: "border-border bg-muted text-muted-foreground",
  };
  return (
    <Badge variant="outline" className={styles[status]}>
      {biddingStatusLabel(status)}
    </Badge>
  );
}

export function MyBidsDashboard({ subTab }: { subTab?: string }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const activeTabObj =
    MY_BIDS_TABS.find((t) => t.value === subTab) ?? MY_BIDS_TABS[0];
  const activeTab: MyBidsSubTab = activeTabObj.value;
  const statusFilter = activeTabObj.status;

  const [page, setPage] = useState(1);
  const [bidToWithdraw, setBidToWithdraw] = useState<MyBid | null>(null);

  const handleTabChange = (value: string) => {
    setPage(1);
    navigate({
      to: "/dashboard",
      search: (prev) => ({ ...prev, tab: "my-bids", subTab: value }),
      replace: true,
    });
  };

  const { data, isLoading, isFetching, refetch } = useQuery<PaginatedMyBids>({
    queryKey: ["my-bids", statusFilter ?? "ALL", page],
    queryFn: () => {
      const params = new URLSearchParams({
        page: String(page),
        limit: "10",
      });
      if (statusFilter) params.set("status", statusFilter);
      return api(`/bids/mine?${params.toString()}`);
    },
    staleTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: "always",
  });

  const withdrawMutation = useMutation({
    mutationFn: (bid: MyBid) =>
      api(`/bids/${bid.id}/withdraw`, { method: "PATCH" }),
    onSuccess: (_res, bid) => {
      toast.success("Bid withdrawn.");
      setBidToWithdraw(null);
      queryClient.invalidateQueries({ queryKey: ["bidding", bid.adId] });
      queryClient.invalidateQueries({ queryKey: ["advertisement"] });
    },
    onError: (err: Error) => {
      toast.error(err.message || "Failed to withdraw bid.");
      setBidToWithdraw(null);
    },
    onSettled: () => {
      refetch();
    },
  });

  const columns: Column<Record<string, unknown>>[] = [
    {
      key: "ad",
      label: "Advertisement",
      render: (row) => {
        const ad = row.ad as MyBid["ad"] | undefined;
        return ad ? (
          <Link
            to="/listing/$id"
            params={{ id: String(ad.id) }}
            className="font-medium line-clamp-1 max-w-[220px] hover:text-brand hover:underline inline-flex items-center gap-1"
          >
            {ad.title}
            <ExternalLink className="h-3 w-3 shrink-0 opacity-60" />
          </Link>
        ) : (
          <span className="text-xs text-muted-foreground">—</span>
        );
      },
    },
    {
      key: "amount",
      label: "Your Bid (LKR)",
      render: (row) => (
        <div className="flex items-center gap-2">
          <span className="font-semibold tabular-nums">
            {formatLkr(String(row.amount))}
          </span>
          {Boolean(row.isHighest) && (
            <Badge
              variant="outline"
              className="border-brand/30 bg-brand/10 text-brand text-[10px] px-1.5 py-0 h-4"
            >
              Highest
            </Badge>
          )}
        </div>
      ),
    },
    {
      key: "status",
      label: "Bid Status",
      render: (row) => bidStatusBadge(row.status as BidStatus),
    },
    {
      key: "biddingStatus",
      label: "Listing Bidding",
      render: (row) => biddingBadge(row.biddingStatus as BiddingStatus),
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
        const bid = row as unknown as MyBid;
        // Withdrawal is only allowed while the bid is PENDING and bidding is OPEN.
        if (bid.status !== "PENDING" || bid.biddingStatus !== "OPEN") {
          return null;
        }
        return (
          <Button
            size="sm"
            variant="outline"
            className="h-7 gap-1.5 text-xs border-destructive/30 text-destructive hover:bg-destructive/10"
            disabled={withdrawMutation.isPending}
            onClick={() => setBidToWithdraw(bid)}
          >
            <Undo2 className="h-3.5 w-3.5" />
            Withdraw
          </Button>
        );
      },
    },
  ];

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight flex items-center gap-2">
            <Gavel className="h-6 w-6 text-brand" />
            My Bids
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Track bids you have placed across listings. Pending bids can be withdrawn while bidding is open.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          className="h-8 gap-1.5 shrink-0"
          disabled={isFetching}
          onClick={() => refetch()}
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} />
          Refresh
        </Button>
      </div>

      <Tabs value={activeTab} onValueChange={handleTabChange}>
        <TabsList className="mb-4 flex-wrap h-auto">
          {MY_BIDS_TABS.map((t) => (
            <TabsTrigger key={t.value} value={t.value}>
              {t.label}
            </TabsTrigger>
          ))}
        </TabsList>

        <DataTable
          columns={columns}
          data={(data?.data as unknown as Record<string, unknown>[]) ?? []}
          meta={data?.meta}
          onPageChange={setPage}
          isLoading={isLoading}
          emptyMessage={
            statusFilter
              ? `No ${activeTabObj.label.toLowerCase()} bids found.`
              : "You haven't placed any bids yet."
          }
        />
      </Tabs>

      <AlertDialog
        open={bidToWithdraw !== null}
        onOpenChange={(open) => !open && setBidToWithdraw(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Withdraw your bid?</AlertDialogTitle>
            <AlertDialogDescription>
              {bidToWithdraw && (
                <>
                  Withdraw your bid of{" "}
                  <span className="font-semibold text-foreground">
                    LKR {formatLkr(bidToWithdraw.amount)}
                  </span>{" "}
                  on{" "}
                  <span className="font-semibold text-foreground">
                    {bidToWithdraw.ad.title}
                  </span>
                  ?
                </>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={withdrawMutation.isPending}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={withdrawMutation.isPending}
              onClick={(e) => {
                e.preventDefault();
                if (bidToWithdraw) {
                  withdrawMutation.mutate(bidToWithdraw);
                }
              }}
            >
              {withdrawMutation.isPending ? "Withdrawing…" : "Withdraw Bid"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
