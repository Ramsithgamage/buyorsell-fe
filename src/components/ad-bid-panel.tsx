import { useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Clock, Gavel, Loader2, MapPin, MessageSquare, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import {
  type BiddingStatus,
  type BiddingSummary,
  biddingStatusLabel,
  compareMoney,
  formatLkr,
  formatStaticDateTime,
  generateIdempotencyKey,
  isValidMoney,
  toCents,
} from "@/lib/bidding";
import { useProfile } from "@/hooks/use-profile";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

interface AdBidPanelProps {
  adId: number;
  sellerId: number;
  adIsActive?: boolean;
  initialSummary?: BiddingSummary | null;
}

function statusBadgeStyle(status: BiddingStatus): string {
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

export function AdBidPanel({
  adId,
  sellerId,
  adIsActive = true,
  initialSummary,
}: AdBidPanelProps) {
  const queryClient = useQueryClient();
  const { data: profile } = useProfile();

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [amount, setAmount] = useState("");
  const [address, setAddress] = useState("");
  const [message, setMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Kept across network retries; cleared on success, 422, or any form input change.
  const idempotencyKeyRef = useRef<string | null>(null);
  const resetIdempotencyKey = () => {
    idempotencyKeyRef.current = null;
  };

  const {
    data: summary,
    isLoading,
    isFetching,
    refetch,
  } = useQuery<BiddingSummary>({
    queryKey: ["bidding", adId],
    queryFn: () => api(`/advertisements/${adId}/bidding`),
    initialData: initialSummary ?? undefined,
    staleTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: "always",
    retry: false,
  });

  const placeBidMutation = useMutation({
    mutationFn: async (payload: {
      amount: string;
      address: string;
      message?: string;
      key: string;
    }) => {
      const { key, ...body } = payload;
      return api(`/advertisements/${adId}/bids`, {
        method: "POST",
        headers: {
          "Idempotency-Key": key,
        },
        body: JSON.stringify(body),
      });
    },
    onSuccess: () => {
      resetIdempotencyKey();
      setAmount("");
      setMessage("");
      setErrorMessage(null);
      setIsFormOpen(false);
      toast.success("Bid placed successfully!");
      queryClient.invalidateQueries({ queryKey: ["my-bids"] });
      queryClient.invalidateQueries({ queryKey: ["advertisement"] });
    },
    onError: (err: Error & { status?: number }) => {
      if (err.status === 422) {
        resetIdempotencyKey();
      }
      const msg = err.message || "Failed to place bid. Please try again.";
      setErrorMessage(msg);
      toast.error(msg);
    },
    onSettled: () => {
      refetch();
    },
  });

  if (isLoading && !summary) {
    return (
      <div className="rounded-xl border bg-card p-5 text-sm text-muted-foreground">
        Loading bidding details…
      </div>
    );
  }

  if (!summary) return null;

  const isOwner = Boolean(profile && profile.id === sellerId);
  const isBuyerRole = Boolean(
    profile && (profile.role === "USER" || (profile.role as string) === "user"),
  );
  const biddingOpen = summary.status === "OPEN" && adIsActive;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const trimmedAmount = amount.trim();
    if (!trimmedAmount || !isValidMoney(trimmedAmount) || toCents(trimmedAmount) <= 0n) {
      setErrorMessage("Enter a valid positive bid amount with up to 2 decimal places.");
      return;
    }
    if (summary.minPrice && compareMoney(trimmedAmount, summary.minPrice) < 0) {
      setErrorMessage(
        `Bid must be at least the minimum price of LKR ${formatLkr(summary.minPrice)}.`,
      );
      return;
    }
    if (
      summary.minimumNextBid &&
      compareMoney(trimmedAmount, summary.minimumNextBid) < 0
    ) {
      setErrorMessage(
        `Bid must be at least LKR ${formatLkr(summary.minimumNextBid)}.`,
      );
      return;
    }
    if (!address.trim()) {
      setErrorMessage("Shipping address is required.");
      return;
    }

    if (!idempotencyKeyRef.current) {
      idempotencyKeyRef.current = generateIdempotencyKey();
    }

    placeBidMutation.mutate({
      amount: trimmedAmount,
      address: address.trim(),
      message: message.trim() || undefined,
      key: idempotencyKeyRef.current,
    });
  };

  return (
    <div className="rounded-xl border bg-card p-5 space-y-4 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Gavel className="h-4 w-4 text-brand" />
          <h3 className="font-semibold text-base">Bidding</h3>
          <Badge variant="outline" className={statusBadgeStyle(summary.status)}>
            {biddingStatusLabel(summary.status)}
          </Badge>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-7 w-7 text-muted-foreground"
          title="Refresh bidding status"
          disabled={isFetching}
          onClick={() => refetch()}
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} />
        </Button>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 rounded-lg bg-muted/40 p-3 text-sm">
        <div>
          <p className="text-xs text-muted-foreground">Minimum Bid</p>
          <p className="font-semibold tabular-nums">
            {summary.minPrice ? `LKR ${formatLkr(summary.minPrice)}` : "No minimum"}
          </p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">Highest Bid</p>
          <p className="font-semibold tabular-nums">
            {summary.highestAmount ? `LKR ${formatLkr(summary.highestAmount)}` : "No bids yet"}
          </p>
          <p className="text-[11px] text-muted-foreground">
            {summary.bidCount} pending {summary.bidCount === 1 ? "bid" : "bids"}
          </p>
        </div>
        {summary.status === "OPEN" && summary.minimumNextBid && (
          <div className="col-span-2 sm:col-span-1">
            <p className="text-xs text-muted-foreground">Minimum Next Bid</p>
            <p className="font-semibold text-brand tabular-nums">
              LKR {formatLkr(summary.minimumNextBid)}
            </p>
          </div>
        )}
      </div>

      {summary.expiresAt && (
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Clock className="h-3.5 w-3.5 shrink-0" />
          <span>
            {summary.status === "OPEN" ? "Bidding ends:" : "Bidding ended:"}{" "}
            <span className="font-medium text-foreground">
              {formatStaticDateTime(summary.expiresAt)}
            </span>
          </span>
        </div>
      )}

      {summary.status === "ACCEPTED" && (
        <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
          A bid has been accepted and this item is sold.
        </p>
      )}

      {summary.status === "ENDED" && (
        <p className="text-xs text-amber-700 dark:text-amber-400">
          Bidding has ended and is awaiting the seller's decision.
        </p>
      )}

      {summary.status === "CLOSED" && (
        <p className="text-xs text-muted-foreground">
          Bidding is closed for this advertisement.
        </p>
      )}

      {biddingOpen && !profile && (
        <div className="pt-2 border-t flex items-center justify-between gap-3">
          <p className="text-xs text-muted-foreground">Sign in to place a bid on this item.</p>
          <Link to="/auth">
            <Button size="sm" className="gap-1.5 bg-brand text-brand-foreground hover:bg-brand/90">
              <Gavel className="h-3.5 w-3.5" />
              Place a bid
            </Button>
          </Link>
        </div>
      )}

      {biddingOpen && profile && isOwner && (
        <p className="pt-2 border-t text-xs text-muted-foreground">
          You own this advertisement. Manage incoming bids from your dashboard.
        </p>
      )}

      {biddingOpen && profile && !isOwner && !isBuyerRole && (
        <p className="pt-2 border-t text-xs text-muted-foreground">
          Only buyer accounts can place bids.
        </p>
      )}

      {biddingOpen && profile && !isOwner && isBuyerRole && !isFormOpen && (
        <div className="pt-2 border-t">
          <Button
            id={`place-bid-btn-${adId}`}
            type="button"
            className="w-full gap-2 bg-brand text-brand-foreground hover:bg-brand/90"
            onClick={() => {
              setErrorMessage(null);
              setIsFormOpen(true);
            }}
          >
            <Gavel className="h-4 w-4" />
            Place a bid
          </Button>
        </div>
      )}

      {biddingOpen && profile && !isOwner && isBuyerRole && isFormOpen && (
        <form onSubmit={handleSubmit} className="space-y-3 pt-3 border-t">
          {errorMessage && (
            <div className="rounded-lg bg-destructive/10 border border-destructive/20 p-2.5 text-xs text-destructive">
              {errorMessage}
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor={`bid-amount-${adId}`}>
              Your Bid (LKR) <span className="text-destructive">*</span>
            </Label>
            <Input
              id={`bid-amount-${adId}`}
              type="number"
              step="0.01"
              min={summary.minimumNextBid ?? summary.minPrice ?? "0.01"}
              placeholder={summary.minimumNextBid ?? summary.minPrice ?? "0.01"}
              value={amount}
              onChange={(e) => {
                resetIdempotencyKey();
                setAmount(e.target.value);
              }}
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor={`bid-address-${adId}`}>
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5" />
                Shipping Address <span className="text-destructive">*</span>
              </span>
            </Label>
            <Textarea
              id={`bid-address-${adId}`}
              placeholder="Full shipping address (used for the order if your bid is accepted)…"
              value={address}
              onChange={(e) => {
                resetIdempotencyKey();
                setAddress(e.target.value);
              }}
              className="min-h-[72px] resize-none"
              maxLength={1000}
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor={`bid-message-${adId}`}>
              <span className="inline-flex items-center gap-1.5">
                <MessageSquare className="h-3.5 w-3.5" />
                Message to Seller{" "}
                <span className="text-xs font-normal text-muted-foreground">(optional)</span>
              </span>
            </Label>
            <Textarea
              id={`bid-message-${adId}`}
              placeholder="Optional note for the seller…"
              value={message}
              onChange={(e) => {
                resetIdempotencyKey();
                setMessage(e.target.value);
              }}
              className="min-h-[60px] resize-none"
              maxLength={1000}
            />
          </div>

          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={placeBidMutation.isPending}
              onClick={() => {
                setErrorMessage(null);
                setIsFormOpen(false);
              }}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              className="flex-1 bg-brand text-brand-foreground hover:bg-brand/90"
              disabled={placeBidMutation.isPending}
            >
              {placeBidMutation.isPending && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              {placeBidMutation.isPending ? "Placing bid…" : "Place a bid"}
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
