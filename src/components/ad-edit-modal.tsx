import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Gavel } from "lucide-react";
import { api } from "@/lib/api";
import {
  type BiddingSummary,
  DEFAULT_BID_MIN_INCREMENT,
  isValidMoney,
  toCents,
  toDatetimeLocalValue,
} from "@/lib/bidding";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";

const editSchema = z.object({
  title: z.string().min(3, "Title must be at least 3 characters").max(100),
  description: z.string().min(10, "Description must be at least 10 characters"),
  price: z.string(),
  biddingEnabled: z.boolean(),
  bidMinPrice: z.string(),
  bidMinIncrement: z.string(),
  bidExpiresAt: z.string(),
});

type EditFormValues = z.infer<typeof editSchema>;

interface AdEditModalProps {
  ad: {
    id: number;
    title: string;
    description: string;
    price: number | null;
    biddingEnabled?: boolean;
    biddingSummary?: BiddingSummary | null;
  };
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
}

export function AdEditModal({ ad, isOpen, onOpenChange, onSuccess }: AdEditModalProps) {
  const queryClient = useQueryClient();
  const [minPriceCustomized, setMinPriceCustomized] = useState(false);

  const { data: fetchedSummary } = useQuery<BiddingSummary>({
    queryKey: ["bidding", ad.id],
    queryFn: () => api(`/advertisements/${ad.id}/bidding`),
    enabled: isOpen && Boolean(ad.biddingEnabled || ad.biddingSummary),
    staleTime: 0,
    retry: false,
  });

  const summary = fetchedSummary ?? ad.biddingSummary ?? null;
  const alreadyEnabled = Boolean(ad.biddingEnabled || summary);
  const configLocked = Boolean(
    summary && (summary.status !== "OPEN" || summary.bidCount > 0),
  );

  const initialPriceStr = ad.price != null ? String(ad.price) : "";

  const form = useForm<EditFormValues>({
    resolver: zodResolver(editSchema),
    defaultValues: {
      title: ad.title,
      description: ad.description,
      price: initialPriceStr,
      biddingEnabled: alreadyEnabled,
      bidMinPrice: summary?.minPrice ?? "",
      bidMinIncrement: summary?.minIncrement ?? "",
      bidExpiresAt: toDatetimeLocalValue(summary?.expiresAt),
    },
  });

  useEffect(() => {
    if (!isOpen) return;
    const priceStr = ad.price != null ? String(ad.price) : "";
    setMinPriceCustomized(alreadyEnabled);
    form.reset({
      title: ad.title,
      description: ad.description,
      price: priceStr,
      biddingEnabled: alreadyEnabled,
      bidMinPrice: summary?.minPrice ?? "",
      bidMinIncrement: summary?.minIncrement ?? "",
      bidExpiresAt: toDatetimeLocalValue(summary?.expiresAt),
    });
  }, [
    isOpen,
    ad.id,
    ad.title,
    ad.description,
    ad.price,
    alreadyEnabled,
    summary?.minPrice,
    summary?.minIncrement,
    summary?.expiresAt,
    form,
  ]);

  const biddingEnabled = form.watch("biddingEnabled");

  const mutation = useMutation({
    mutationFn: async (values: EditFormValues) => {
      const trimmedPrice = values.price.trim();
      if (!values.biddingEnabled && !trimmedPrice) {
        throw new Error("Price is required when bidding is not enabled.");
      }

      let parsedPrice: number | null = null;
      let priceCents: bigint | null = null;
      if (trimmedPrice) {
        const numeric = Number(trimmedPrice);
        if (!Number.isFinite(numeric) || numeric <= 0) {
          throw new Error("Price must be greater than 0.");
        }
        parsedPrice = numeric;
        priceCents = toCents(numeric.toFixed(2));
      }

      if (configLocked && summary && priceCents !== null) {
        if (summary.minPrice && priceCents < toCents(summary.minPrice)) {
          throw new Error(
            `Price cannot be lower than the bidding minimum price (LKR ${summary.minPrice}).`,
          );
        }
        if (
          !summary.minPrice &&
          summary.minIncrement &&
          priceCents < toCents(summary.minIncrement)
        ) {
          throw new Error(
            `Price cannot be lower than the bid gap (LKR ${summary.minIncrement}).`,
          );
        }
      }

      const initialExpiresLocal = toDatetimeLocalValue(summary?.expiresAt);
      let shouldUpdateBidding = false;
      let biddingPayload: {
        minPrice: string | null;
        minIncrement: string;
        expiresAt: string | null;
      } | null = null;

      if (values.biddingEnabled && !configLocked) {
        const trimmedMin = values.bidMinPrice.trim();
        let nextMinPrice: string | null = null;
        let nextMinCents: bigint | null = null;

        if (trimmedMin) {
          if (!isValidMoney(trimmedMin) || toCents(trimmedMin) <= 0n) {
            throw new Error(
              "Minimum bid price must be a positive amount with up to 2 decimals.",
            );
          }
          nextMinCents = toCents(trimmedMin);
          if (priceCents !== null && nextMinCents > priceCents) {
            throw new Error("Minimum bid price cannot exceed the listing price.");
          }
          nextMinPrice = trimmedMin;
        }

        const effectiveInc =
          values.bidMinIncrement.trim() || DEFAULT_BID_MIN_INCREMENT;
        if (!isValidMoney(effectiveInc) || toCents(effectiveInc) <= 0n) {
          throw new Error(
            "Bid gap must be a positive amount (at least 0.01) with up to 2 decimals.",
          );
        }
        const incCents = toCents(effectiveInc);
        if (nextMinCents !== null && incCents > nextMinCents) {
          throw new Error("Bid gap cannot exceed the minimum bid price.");
        }
        if (nextMinCents === null && priceCents !== null && incCents > priceCents) {
          throw new Error("Bid gap cannot exceed the listing price.");
        }

        let expiresIso: string | null = null;
        if (values.bidExpiresAt.trim()) {
          const expDate = new Date(values.bidExpiresAt);
          if (Number.isNaN(expDate.getTime()) || expDate.getTime() <= Date.now()) {
            throw new Error("Bidding expiry must be a future date and time.");
          }
          expiresIso = expDate.toISOString();
        }

        const prevMinCents = summary?.minPrice ? toCents(summary.minPrice) : null;
        const prevIncCents = summary?.minIncrement
          ? toCents(summary.minIncrement)
          : null;
        const minChanged = !summary || prevMinCents !== nextMinCents;
        const incChanged = !summary || prevIncCents !== incCents;
        const expChanged = values.bidExpiresAt.trim() !== initialExpiresLocal;
        shouldUpdateBidding =
          !alreadyEnabled || minChanged || incChanged || expChanged;

        if (shouldUpdateBidding) {
          biddingPayload = {
            minPrice: nextMinPrice,
            minIncrement: effectiveInc,
            expiresAt: expiresIso,
          };
        }
      }

      const patchAd = () =>
        api(`/advertisements/${ad.id}`, {
          method: "PATCH",
          body: JSON.stringify({
            title: values.title,
            description: values.description,
            price: parsedPrice,
          }),
        });

      const putBidding = () =>
        api(`/advertisements/${ad.id}/bidding`, {
          method: "PUT",
          body: JSON.stringify(biddingPayload),
        });

      if (!shouldUpdateBidding || !biddingPayload) {
        return patchAd();
      }

      const oldPriceCents =
        ad.price != null ? toCents(Number(ad.price).toFixed(2)) : null;
      const putFirst =
        oldPriceCents === null ||
        (biddingPayload.minPrice !== null
          ? toCents(biddingPayload.minPrice) <= oldPriceCents
          : toCents(biddingPayload.minIncrement) <= oldPriceCents);

      if (putFirst) {
        await putBidding();
        return patchAd();
      }

      const updated = await patchAd();
      await putBidding();
      return updated;
    },
    onSuccess: () => {
      toast.success("Advertisement updated successfully");
      queryClient.invalidateQueries({ queryKey: ["listings"] });
      queryClient.invalidateQueries({ queryKey: ["home-listings"] });
      queryClient.invalidateQueries({ queryKey: ["wishlist"] });
      queryClient.invalidateQueries({ queryKey: ["advertisement"] });
      queryClient.invalidateQueries({ queryKey: ["bidding", ad.id] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-my-ads"] });
      onSuccess();
      onOpenChange(false);
    },
    onError: (error: Error) => {
      toast.error(error.message || "Failed to update advertisement");
    },
  });

  const onSubmit = (values: EditFormValues) => {
    mutation.mutate(values);
  };

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[520px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Edit Advertisement</DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="title"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Title</FormLabel>
                  <FormControl>
                    <Input placeholder="Ad title" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Description</FormLabel>
                  <FormControl>
                    <Textarea placeholder="Detailed description..." {...field} rows={4} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="price"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>
                    Price (LKR){" "}
                    {biddingEnabled && (
                      <span className="text-xs font-normal text-muted-foreground">
                        (optional)
                      </span>
                    )}
                  </FormLabel>
                  <FormControl>
                    <Input
                      type="number"
                      step="0.01"
                      min="0.01"
                      placeholder={
                        biddingEnabled ? "Leave empty to hide price" : "0.00"
                      }
                      {...field}
                      onChange={(e) => {
                        field.onChange(e);
                        if (!minPriceCustomized && !configLocked) {
                          form.setValue("bidMinPrice", e.target.value);
                        }
                      }}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="rounded-lg border p-4 space-y-4">
              <FormField
                control={form.control}
                name="biddingEnabled"
                render={({ field }) => (
                  <FormItem className="flex items-center justify-between gap-3 space-y-0">
                    <div className="space-y-0.5">
                      <FormLabel className="flex items-center gap-1.5 text-sm font-medium">
                        <Gavel className="h-4 w-4 text-brand" />
                        Enable bidding
                      </FormLabel>
                      <p className="text-xs text-muted-foreground">
                        {alreadyEnabled
                          ? configLocked
                            ? "Bidding configuration is locked because bids exist or bidding has ended."
                            : "Update minimum bid, bid gap, or expiry while no bids have been placed."
                          : "Allow buyers to place ascending bids on this listing."}
                      </p>
                    </div>
                    <FormControl>
                      <Switch
                        checked={field.value}
                        onCheckedChange={(checked) => {
                          field.onChange(checked);
                          if (checked && !minPriceCustomized && !configLocked) {
                            form.setValue("bidMinPrice", form.getValues("price"));
                          }
                        }}
                        disabled={alreadyEnabled}
                      />
                    </FormControl>
                  </FormItem>
                )}
              />

              {biddingEnabled && (
                <div className="grid gap-3 sm:grid-cols-2 pt-2 border-t">
                  <FormField
                    control={form.control}
                    name="bidMinPrice"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>
                          Minimum Bid (LKR){" "}
                          <span className="text-xs font-normal text-muted-foreground">
                            (optional)
                          </span>
                        </FormLabel>
                        <FormControl>
                          <Input
                            type="number"
                            step="0.01"
                            min="0.01"
                            placeholder="No minimum"
                            disabled={configLocked}
                            {...field}
                            onChange={(e) => {
                              setMinPriceCustomized(true);
                              field.onChange(e);
                            }}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="bidMinIncrement"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>
                          Bid Gap (LKR){" "}
                          <span className="text-xs font-normal text-muted-foreground">
                            (optional)
                          </span>
                        </FormLabel>
                        <FormControl>
                          <Input
                            type="number"
                            step="0.01"
                            min="0.01"
                            placeholder="1.00 (default)"
                            disabled={configLocked}
                            {...field}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="bidExpiresAt"
                    render={({ field }) => (
                      <FormItem className="sm:col-span-2">
                        <FormLabel>Expiry (optional)</FormLabel>
                        <FormControl>
                          <Input
                            type="datetime-local"
                            disabled={configLocked}
                            {...field}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={mutation.isPending}>
                {mutation.isPending ? "Saving..." : "Save changes"}
              </Button>
            </div>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
