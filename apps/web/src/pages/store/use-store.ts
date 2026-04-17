import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  generateMockListings,
  generateMockInstalled,
  type MarketplaceListingItem,
  type InstalledCapability,
  type StoreFilters,
  type StoreSortField,
} from "./mock-data.js";

interface UseStoreParams {
  filters: StoreFilters;
  sort: StoreSortField;
}

interface UseStoreResult {
  listings: MarketplaceListingItem[];
  allFiltered: MarketplaceListingItem[];
  loading: boolean;
  total: number;
  hasMore: boolean;
  loadMore: () => void;
  refresh: () => void;
}

const PAGE_SIZE = 12;

export function useStore({ filters, sort }: UseStoreParams): UseStoreResult {
  const [allListings, setAllListings] = useState<MarketplaceListingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(0);
  const mockRef = useRef<MarketplaceListingItem[]>([]);

  const fetchListings = useCallback(() => {
    setLoading(true);

    const params = new URLSearchParams();
    if (filters.search) params.set("q", filters.search);
    if (filters.categories?.length) params.set("category", filters.categories.join(","));
    if (filters.pricing?.length) params.set("pricing", filters.pricing.join(","));
    if (filters.minRating) params.set("minRating", String(filters.minRating));
    if (filters.featured) params.set("featured", "true");

    fetch(`/api/v1/marketplace/listings?${params}`)
      .then((res) => {
        if (!res.ok) throw new Error(`Erreur ${res.status}`);
        return res.json() as Promise<{ data: MarketplaceListingItem[] }>;
      })
      .then((data) => {
        setAllListings(data.data);
        setLoading(false);
      })
      .catch(() => {
        if (!mockRef.current.length) {
          mockRef.current = generateMockListings();
        }
        setAllListings(mockRef.current);
        setLoading(false);
      });
  }, [filters]);

  useEffect(() => {
    fetchListings();
    setPage(0);
  }, [fetchListings]);

  const allFiltered = useMemo(() => {
    let result = [...allListings];

    if (filters.search) {
      const q = filters.search.toLowerCase();
      result = result.filter(
        (l) =>
          l.title.toLowerCase().includes(q) ||
          l.shortDescription.toLowerCase().includes(q) ||
          l.tags.some((t) => t.toLowerCase().includes(q)),
      );
    }
    if (filters.categories?.length) {
      result = result.filter((l) => filters.categories!.includes(l.category));
    }
    if (filters.pricing?.length) {
      result = result.filter((l) => filters.pricing!.includes(l.pricingModel));
    }
    if (filters.minRating) {
      result = result.filter((l) => l.avgRating !== null && l.avgRating >= filters.minRating!);
    }
    if (filters.featured) {
      result = result.filter((l) => l.isFeatured);
    }
    if (filters.tags?.length) {
      result = result.filter((l) => l.tags.some((t) => filters.tags!.includes(t)));
    }

    result.sort((a, b) => {
      let cmp = 0;
      switch (sort.field) {
        case "popularity":
          cmp = a.installCount - b.installCount;
          break;
        case "rating":
          cmp = (a.avgRating ?? 0) - (b.avgRating ?? 0);
          break;
        case "newest":
          cmp = (a.publishedAt ?? "").localeCompare(b.publishedAt ?? "");
          break;
        case "name":
          cmp = a.title.localeCompare(b.title, "fr");
          break;
      }
      return sort.direction === "desc" ? -cmp : cmp;
    });

    return result;
  }, [allListings, filters, sort]);

  const listings = useMemo(() => allFiltered.slice(0, (page + 1) * PAGE_SIZE), [allFiltered, page]);
  const hasMore = listings.length < allFiltered.length;

  return {
    listings,
    allFiltered,
    loading,
    total: allFiltered.length,
    hasMore,
    loadMore: () => setPage((p) => p + 1),
    refresh: fetchListings,
  };
}

export function useInstalledCapabilities() {
  const [installed, setInstalled] = useState<InstalledCapability[]>([]);
  const [loading, setLoading] = useState(true);
  const mockListingsRef = useRef<MarketplaceListingItem[]>([]);

  const fetchInstalled = useCallback(() => {
    setLoading(true);

    fetch("/api/v1/marketplace/installed")
      .then((res) => {
        if (!res.ok) throw new Error(`Erreur ${res.status}`);
        return res.json() as Promise<{ data: InstalledCapability[] }>;
      })
      .then((data) => {
        setInstalled(data.data);
        setLoading(false);
      })
      .catch(() => {
        if (!mockListingsRef.current.length) {
          mockListingsRef.current = generateMockListings();
        }
        setInstalled(generateMockInstalled(mockListingsRef.current));
        setLoading(false);
      });
  }, []);

  useEffect(() => {
    fetchInstalled();
  }, [fetchInstalled]);

  return { installed, loading, refresh: fetchInstalled };
}
