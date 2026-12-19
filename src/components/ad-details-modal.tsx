import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useProfile } from "@/hooks/use-profile";
import { toast } from "sonner";
import { MapPin, Tag } from "lucide-react";

import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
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
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { ImageGallery } from "@/components/image-gallery";
import { AdEditModal } from "@/components/ad-edit-modal";
import { AdBidPanel } from "@/components/ad-bid-panel";
import { OrderFormModal } from "@/components/order-form-modal";
import { WishlistButton } from "@/components/wishlist-button";

interface SubCategory {
  id: number;
  name: string;
  slug: string;
}

interface CategoryTreeItem {
  id: number;
  name: string;
  slug: string;
  parentId: number | null;
  children?: SubCategory[];
}

interface AdDetailsModalProps {
  id?: number | null;
  slug?: string | null;
  onClose: () => void;
}

export function AdDetailsModal({ id, slug, onClose }: AdDetailsModalProps) {
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [isOrderOpen, setIsOrderOpen] = useState(false);
  const queryClient = useQueryClient();
  const { data: profile } = useProfile();

  const { data: categories } = useQuery({
    queryKey: ["cats"],
    queryFn: async () => {
      const data = await api("/categories");
      return (data ?? []) as CategoryTreeItem[];
    },
  });

  const { data: ad, isLoading, isError } = useQuery({
    queryKey: slug ? ["advertisement", "slug", slug] : ["advertisement", id],
    queryFn: async () => {
      const data = await api(
        slug
          ? `/advertisements/slug/${encodeURIComponent(slug)}`
          : `/advertisements/${id}`,
      );
      return data;
    },
    enabled: !!(slug || id),
    retry: false, // a 404 (deleted ad) should show the fallback immediately
  });

  const getCategoryName = () => {
    if (ad?.category?.name) return ad.category.name;
    if (!ad?.categoryId || !categories) return null;
    for (const cat of categories) {
      if (cat.id === ad.categoryId) return cat.name;
      const sub = cat.children?.find((s: SubCategory) => s.id === ad.categoryId);
      if (sub) return sub.name;
    }
    return null;
  };

  const categoryName = getCategoryName();

  const deleteMutation = useMutation({
    mutationFn: async () => {
      await api(`/advertisements/${ad?.id ?? id}`, { method: "DELETE" });
    },
    onSuccess: () => {
      toast.success("Advertisement deleted");
      queryClient.invalidateQueries({ queryKey: ["listings"] });
      onClose();
    },
    onError: (error: Error) => {
      toast.error(error.message || "Failed to delete advertisement");
    },
  });

  if (!id && !slug) return null;

  const isOwner = profile && ad && profile.id === ad.userId;
  const isAdmin = profile && (profile.role === "ADMIN" || (profile.role as string) === "admin");
  const showEdit = isOwner;
  const showDelete = isOwner || isAdmin;
  // Only regular USER accounts (who are not the ad owner) can place direct orders on non-bidding ads
  const isRegularUser = profile && (profile.role === "USER" || (profile.role as string) === "user");
  const isBidAd = Boolean(ad?.biddingEnabled || ad?.biddingSummary);
  const canOrder = Boolean(
    isRegularUser && ad && !isBidAd && !ad.isSold && profile.id !== ad.userId,
  );

  return (
    <>
      <Dialog open={!!(id || slug)} onOpenChange={(open) => !open && onClose()}>
        <DialogContent className="max-w-5xl w-[95vw] h-[90vh] p-0 overflow-hidden bg-background/95 backdrop-blur-sm border shadow-2xl flex flex-col data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 sm:rounded-xl">
          <DialogTitle className="sr-only">Advertisement Details</DialogTitle>
          <DialogDescription className="sr-only">View complete details of this advertisement</DialogDescription>

          <div className="flex-1 overflow-y-auto">
            <div className="p-4 md:p-8">
              {isLoading ? (
                <div className="grid md:grid-cols-2 gap-8">
                  <Skeleton className="aspect-[4/3] w-full rounded-xl" />
                  <div className="space-y-4">
                    <Skeleton className="h-10 w-3/4" />
                    <Skeleton className="h-6 w-1/4" />
                    <Skeleton className="h-32 w-full mt-8" />
                    <Skeleton className="h-12 w-1/3" />
                  </div>
                </div>
              ) : isError || !ad ? (
                <div className="flex flex-col items-center justify-center py-20 text-center">
                  <p className="text-muted-foreground mb-4">This advertisement is no longer available.</p>
                  <Button variant="outline" onClick={onClose}>Close</Button>
                </div>
              ) : (
                <div className="grid md:grid-cols-2 gap-8">
                  {/* Left Column - Image Gallery */}
                  <div className="space-y-4">
                    <ImageGallery images={ad.images || []} alt={ad.title} />
                  </div>

                  {/* Right Column - Details */}
                  <div className="flex flex-col h-full">
                    <div className="mb-6">
                      <div className="flex items-start justify-between gap-3">
                        <h1 className="text-3xl md:text-4xl font-bold tracking-tight mb-2 pr-8">{ad.title}</h1>
                        <WishlistButton adId={ad.id} ownerId={ad.userId} className="mr-6 shrink-0 border" />
                      </div>
                      <div className="flex items-center gap-4 text-muted-foreground mt-4 mb-2">
                        {(categoryName || ad.categoryId) && (
                          <div className="flex items-center text-sm">
                            <Tag className="mr-1.5 h-4 w-4" />
                            <span>Category: {categoryName || `Category ${ad.categoryId}`}</span>
                          </div>
                        )}
                        <div className="flex items-center text-sm">
                          <MapPin className="mr-1.5 h-4 w-4" />
                          <span>Listed on: {new Date(ad.createdAt || ad.updatedAt).toLocaleDateString()}</span>
                        </div>
                      </div>
                      {(ad.price != null || ad.isSold) && (
                        <div className="mt-6 mb-8 flex items-center gap-3 flex-wrap">
                          {ad.price != null && (
                            <span className="text-4xl font-bold text-brand">
                              LKR {Number(ad.price).toLocaleString()}
                            </span>
                          )}
                          {ad.isSold && (
                            <Badge className="bg-emerald-600 text-white hover:bg-emerald-600">
                              Sold
                            </Badge>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="prose prose-sm md:prose-base dark:prose-invert max-w-none mb-8 whitespace-pre-wrap">
                      <h3 className="text-lg font-semibold mb-2">Description</h3>
                      <p className="text-muted-foreground">{ad.description || "No description provided."}</p>
                    </div>

                    <div className="mt-auto space-y-6">
                      {/* Owner Info placeholder */}
                      <div className="flex items-center gap-3 p-4 rounded-lg border bg-card">
                        <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center text-primary font-medium">
                          {ad.user ? `${ad.user.firstName.charAt(0)}${ad.user.lastName.charAt(0)}`.toUpperCase() : ad.userId}
                        </div>
                        <div>
                          <p className="font-medium text-sm">{ad.user ? `${ad.user.firstName} ${ad.user.lastName}` : `User ID: ${ad.userId}`}</p>
                          <p className="text-xs text-muted-foreground">Seller on Buy Or Sell</p>
                        </div>
                      </div>

                      {isBidAd && (
                        <AdBidPanel
                          adId={ad.id}
                          sellerId={ad.userId}
                          adIsActive={ad.isActive}
                          initialSummary={ad.biddingSummary ?? null}
                        />
                      )}

                      {/* Action Buttons */}
                      {(canOrder || showEdit || showDelete) && (
                        <div className="space-y-3 pt-4 border-t">
                          {/* Order button — visible to non-owners only */}
                          {canOrder && (
                            <Button
                              id="place-order-btn"
                              className="w-full bg-brand text-brand-foreground hover:bg-brand/90"
                              onClick={() => setIsOrderOpen(true)}
                            >
                              Order
                            </Button>
                          )}

                          {/* Edit / Delete buttons — visible to owner and/or admin */}
                          {(showEdit || showDelete) && (
                            <div className="flex gap-3">
                              {showEdit && (
                                <Button
                                  variant="outline"
                                  className="flex-1"
                                  onClick={() => setIsEditOpen(true)}
                                >
                                  Edit details
                                </Button>
                              )}
                              {showDelete && (
                                <Button
                                  variant="destructive"
                                  className={showEdit ? "flex-1" : "w-full"}
                                  onClick={() => setIsDeleteDialogOpen(true)}
                                >
                                  Delete advertisement
                                </Button>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Nested Dialogs */}
      {ad && (
        <AdEditModal
          ad={ad}
          isOpen={isEditOpen}
          onOpenChange={setIsEditOpen}
          onSuccess={() => {
            queryClient.invalidateQueries({ queryKey: ["advertisement"] });
            queryClient.invalidateQueries({ queryKey: ["listings"] });
          }}
        />
      )}

      {/* Order form — shown to non-owners */}
      {ad && canOrder && (
        <OrderFormModal
          adId={ad.id}
          adTitle={ad.title}
          isOpen={isOrderOpen}
          onOpenChange={setIsOrderOpen}
          onSuccess={onClose}
        />
      )}

      <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone. This will permanently delete your advertisement.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => deleteMutation.mutate()}
            >
              {deleteMutation.isPending ? "Deleting..." : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

export { AdDetailsModal as AdDetailModal };
