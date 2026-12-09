import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  Calendar,
  Filter,
  LayoutGrid,
  List as ListIcon,
  MapPin,
  RotateCcw,
  Search,
  Sparkles,
} from 'lucide-react';
import { motion } from 'motion/react';
import { AppShell } from '../components/layout/AppShell';
import { useAuth } from '../context/AuthContext';
import { itemService } from '../services/itemService';
import {
  CAMPUS_LOCATIONS,
  ITEM_CATEGORIES,
  ItemFilterParams,
  PublicItem,
} from '../types/models';
import { ItemThumbnail } from '../components/ui/ItemThumbnail';
import { ItemStatusBadge, ItemTypeBadge } from '../components/ui/StatusBadge';
import {
  PremiumButton,
  PremiumLinkButton,
  StaggerGrid,
  StaggerItem,
  Tilt3DCard,
} from '../components/ui/MotionPrimitives';
import { formatRelativeTime } from '../utils/itemLogic';
import { DEMO_REPORTER_ID } from '../data/demoItems';

const PAGE_SIZE = 6;

export const BrowseItemsPage: React.FC = () => {
  const { user } = useAuth();
  const isStaffOrAdmin = user?.role === 'staff' || user?.role === 'admin';
  const [searchParams, setSearchParams] = useSearchParams();

  const [search, setSearch] = useState(searchParams.get('q') || '');
  const [typeFilter, setTypeFilter] = useState<'all' | 'lost' | 'found'>(
    (searchParams.get('type') as 'all' | 'lost' | 'found') || 'all'
  );
  const [category, setCategory] = useState(searchParams.get('category') || 'all');
  const [locationFilter, setLocationFilter] = useState(searchParams.get('location') || 'all');
  const [dateRange, setDateRange] = useState<'all' | 'today' | 'week' | 'month'>('all');
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest'>('newest');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const [categories, setCategories] = useState<string[]>([...ITEM_CATEGORIES]);
  const [items, setItems] = useState<PublicItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    itemService.listCategories().then(setCategories).catch(() => {});
  }, []);

  useEffect(() => {
    const qParam = searchParams.get('q');
    if (qParam !== null && qParam !== search) {
      setSearch(qParam);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    const params: ItemFilterParams = {
      search,
      type: typeFilter,
      category,
      location: locationFilter,
      dateRange,
      sort: sortOrder,
    };

    itemService
      .listItems(params)
      .then((res) => {
        if (active) {
          setItems(res);
          setVisibleCount(PAGE_SIZE);
        }
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load items.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [search, typeFilter, category, locationFilter, dateRange, sortOrder]);

  const handleClearFilters = () => {
    setSearch('');
    setTypeFilter('all');
    setCategory('all');
    setLocationFilter('all');
    setDateRange('all');
    setSortOrder('newest');
    setSearchParams({});
  };

  const applyLibraryStationeryDemo = () => {
    setSearch('');
    setTypeFilter('found');
    setCategory('Stationery');
    setLocationFilter('Library');
    setDateRange('all');
    setSortOrder('newest');
  };

  const visibleItems = items.slice(0, visibleCount);
  const hasMore = visibleCount < items.length;
  const isShowingPreviewDemo = items.length > 0 && items.every((i) => i.reporter_id === DEMO_REPORTER_ID);
  const hasActiveFilters =
    search.trim() !== '' ||
    typeFilter !== 'all' ||
    category !== 'all' ||
    locationFilter !== 'all' ||
    dateRange !== 'all';

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Header Row */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-white">
              Browse Campus Items
            </h1>
            <p className="text-sm text-slate-400 mt-1">
              Search and filter lost or found belongings across campus locations.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {isStaffOrAdmin && isShowingPreviewDemo && (
              <PremiumButton
                type="button"
                variant="secondary"
                loading={seeding}
                onClick={async () => {
                  setSeeding(true);
                  setError(null);
                  try {
                    await itemService.seedInitialCampusItems();
                    const fresh = await itemService.listItems({
                      search,
                      type: typeFilter,
                      category,
                      location: locationFilter,
                      dateRange,
                      sort: sortOrder,
                    });
                    setItems(fresh);
                  } catch (err) {
                    setError(
                      err instanceof Error ? err.message : 'Unable to save sample campus items.'
                    );
                  } finally {
                    setSeeding(false);
                  }
                }}
                className="px-3.5 py-2 text-xs whitespace-nowrap"
              >
                {seeding ? 'Saving to Firestore...' : 'Save Demo Items to Firestore'}
              </PremiumButton>
            )}
            <PremiumButton
              type="button"
              variant="secondary"
              onClick={applyLibraryStationeryDemo}
              iconLeft={<Sparkles className="w-3.5 h-3.5 text-[#E2C792]" />}
              className="px-3.5 py-2 text-xs whitespace-nowrap"
            >
              Quick Filter: Found Stationery @ Library
            </PremiumButton>
            <PremiumLinkButton
              to="/report"
              variant="primary"
              className="px-4 py-2 text-xs whitespace-nowrap"
            >
              + Report Item
            </PremiumLinkButton>
          </div>
        </div>

        {/* Filter Bar */}
        <section aria-label="Search and filters" className="glass-obsidian rounded-3xl p-4 sm:p-5 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            {/* Search Input */}
            <div className="md:col-span-4 relative">
              <label htmlFor="browse-search" className="sr-only">
                Search by item name and description
              </label>
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="browse-search"
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search item name or description..."
                className="w-full pl-10 pr-3 py-2.5 rounded-xl input-obsidian text-sm"
              />
            </div>

            {/* Status (Lost/Found) */}
            <div className="md:col-span-2">
              <label htmlFor="filter-status" className="sr-only">
                Lost or Found Status
              </label>
              <select
                id="filter-status"
                aria-label="Lost or Found status"
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value as 'all' | 'lost' | 'found')}
                className="w-full px-3 py-2.5 rounded-xl input-obsidian text-sm"
              >
                <option value="all">All Statuses</option>
                <option value="found">Found</option>
                <option value="lost">Lost</option>
              </select>
            </div>

            {/* Category */}
            <div className="md:col-span-3">
              <label htmlFor="filter-category" className="sr-only">
                Category
              </label>
              <select
                id="filter-category"
                aria-label="Category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl input-obsidian text-sm"
              >
                <option value="all">All Categories</option>
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            {/* Location */}
            <div className="md:col-span-3">
              <label htmlFor="filter-location" className="sr-only">
                Campus Location
              </label>
              <select
                id="filter-location"
                aria-label="Campus Location"
                value={locationFilter}
                onChange={(e) => setLocationFilter(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl input-obsidian text-sm"
              >
                <option value="all">All Locations</option>
                {CAMPUS_LOCATIONS.map((loc) => (
                  <option key={loc} value={loc}>
                    {loc}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/8">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="flex items-center gap-1.5 text-xs text-slate-400">
                <Calendar className="w-3.5 h-3.5 text-[#E2C792]" />
                <label htmlFor="filter-date" className="sr-only">
                  Date range
                </label>
                <select
                  id="filter-date"
                  value={dateRange}
                  onChange={(e) =>
                    setDateRange(e.target.value as 'all' | 'today' | 'week' | 'month')
                  }
                  className="px-2.5 py-1.5 rounded-lg input-obsidian text-xs font-medium"
                >
                  <option value="all">Any Date</option>
                  <option value="today">Last 24 Hours</option>
                  <option value="week">Past 7 Days</option>
                  <option value="month">Past 30 Days</option>
                </select>
              </div>

              <div className="flex items-center gap-1.5 text-xs text-slate-400">
                <Filter className="w-3.5 h-3.5 text-indigo-300" />
                <label htmlFor="filter-sort" className="sr-only">
                  Sort order
                </label>
                <select
                  id="filter-sort"
                  value={sortOrder}
                  onChange={(e) => setSortOrder(e.target.value as 'newest' | 'oldest')}
                  className="px-2.5 py-1.5 rounded-lg input-obsidian text-xs font-medium"
                >
                  <option value="newest">Newest First</option>
                  <option value="oldest">Oldest First</option>
                </select>
              </div>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleClearFilters}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold text-[#E2C792] hover:bg-white/6 inline-flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Clear Filters
                </button>
              )}
            </div>

            <div className="flex items-center gap-3">
              <span className="text-xs font-medium text-slate-400 tabular-nums">
                {loading
                  ? 'Loading...'
                  : `${items.length} item${items.length === 1 ? '' : 's'} found`}
              </span>
              <div className="inline-flex rounded-xl bg-[#0A0F1A] border border-white/10 p-1">
                {(['grid', 'list'] as const).map((mode) => {
                  const active = viewMode === mode;
                  const Icon = mode === 'grid' ? LayoutGrid : ListIcon;
                  return (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setViewMode(mode)}
                      aria-label={mode === 'grid' ? 'Grid view' : 'List view'}
                      aria-pressed={active}
                      className={`relative p-1.5 rounded-lg transition-colors cursor-pointer ${
                        active ? 'text-white' : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="browse-view-pill"
                          transition={{ type: 'spring', stiffness: 360, damping: 32 }}
                          className="absolute inset-0 rounded-lg bg-indigo-600/80 border border-[#E2C792]/30"
                          aria-hidden="true"
                        />
                      )}
                      <Icon className="relative z-10 w-4 h-4" />
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* Results Area */}
        {error ? (
          <div className="rounded-2xl bg-rose-500/12 border border-rose-400/30 p-6 text-center text-sm text-rose-200">
            {error}
          </div>
        ) : loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <div
                key={n}
                className="h-80 rounded-2xl bg-white/[0.04] border border-white/8 animate-pulse"
              />
            ))}
          </div>
        ) : visibleItems.length === 0 ? (
          <div className="glass-obsidian rounded-3xl p-12 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-indigo-500/15 border border-indigo-400/25 text-indigo-300 flex items-center justify-center mx-auto">
              <Search className="w-6 h-6" />
            </div>
            <h2 className="font-display font-bold text-lg text-white">No matching items found</h2>
            <p className="text-sm text-slate-400 max-w-md mx-auto">
              Try adjusting your search keywords, location, or category filters — or submit a report
              so you get alerted if a match turns up.
            </p>
            <div className="flex flex-wrap justify-center gap-3 pt-1">
              {isStaffOrAdmin && !hasActiveFilters && (
                <PremiumButton
                  type="button"
                  variant="secondary"
                  loading={seeding}
                  onClick={async () => {
                    setSeeding(true);
                    setError(null);
                    try {
                      await itemService.seedInitialCampusItems();
                      const fresh = await itemService.listItems({});
                      setItems(fresh);
                    } catch (err) {
                      setError(
                        err instanceof Error ? err.message : 'Unable to load sample campus items.'
                      );
                    } finally {
                      setSeeding(false);
                    }
                  }}
                  className="px-4 py-2 text-xs"
                >
                  {seeding ? 'Loading Sample Items...' : 'Load Sample Campus Items'}
                </PremiumButton>
              )}
              <PremiumButton
                type="button"
                variant="secondary"
                onClick={handleClearFilters}
                className="px-4 py-2 text-xs"
              >
                Clear All Filters
              </PremiumButton>
              <PremiumLinkButton to="/report" variant="primary" className="px-4 py-2 text-xs">
                Report Missing Item
              </PremiumLinkButton>
            </div>
          </div>
        ) : viewMode === 'grid' ? (
          <StaggerGrid
            key={`grid-${typeFilter}-${category}-${locationFilter}-${visibleItems.length}`}
            data-testid="browse-items-grid"
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5"
          >
            {visibleItems.map((item) => (
              <StaggerItem key={item.id}>
                <Tilt3DCard maxTilt={5} className="group rounded-2xl overflow-hidden h-full">
                  <article className="flex flex-col h-full">
                    <div className="relative h-44 bg-[#0B101C] overflow-hidden">
                      <ItemThumbnail
                        src={item.photos[0]?.storage_path}
                        title={item.title}
                        category={item.category}
                      />
                      <div className="absolute top-3 right-3 flex items-center gap-1.5">
                        <ItemTypeBadge type={item.type} />
                      </div>
                    </div>

                    <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                          <span className="font-medium text-[#E2C792]">{item.category}</span>
                          <ItemStatusBadge status={item.status} />
                        </div>
                        <h2 className="font-display font-bold text-base text-white line-clamp-1">
                          {item.title}
                        </h2>
                        <p className="text-xs text-slate-300 line-clamp-2 leading-relaxed">
                          {item.description}
                        </p>
                        <div className="pt-1 flex items-center justify-between text-xs text-slate-400">
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5 text-indigo-300" />
                            {item.location}
                          </span>
                          <span>{formatRelativeTime(item.created_at)}</span>
                        </div>
                      </div>

                      <Link
                        to={`/items/${item.id}`}
                        className="btn-futuristic-secondary w-full py-2.5 px-4 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5"
                      >
                        View Details
                        <ArrowRight className="w-3.5 h-3.5 text-[#E2C792]" />
                      </Link>
                    </div>
                  </article>
                </Tilt3DCard>
              </StaggerItem>
            ))}
          </StaggerGrid>
        ) : (
          <div data-testid="browse-items-list" className="space-y-3">
            {visibleItems.map((item) => (
              <Tilt3DCard key={item.id} maxTilt={3} className="rounded-2xl p-4">
                <article className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4">
                  <div className="w-full sm:w-36 h-28 rounded-xl overflow-hidden shrink-0 bg-[#0B101C]">
                    <ItemThumbnail
                      src={item.photos[0]?.storage_path}
                      title={item.title}
                      category={item.category}
                    />
                  </div>
                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <ItemTypeBadge type={item.type} />
                      <ItemStatusBadge status={item.status} />
                      <span className="text-xs text-slate-400">
                        {item.category} · {item.location} · {formatRelativeTime(item.created_at)}
                      </span>
                    </div>
                    <h2 className="font-display font-bold text-base text-white truncate">
                      {item.title}
                    </h2>
                    <p className="text-xs text-slate-300 line-clamp-2">{item.description}</p>
                  </div>
                  <Link
                    to={`/items/${item.id}`}
                    className="btn-futuristic-secondary px-4 py-2.5 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    View Details <ArrowRight className="w-3.5 h-3.5 text-[#E2C792]" />
                  </Link>
                </article>
              </Tilt3DCard>
            ))}
          </div>
        )}

        {/* Pagination / Load More */}
        {hasMore && !loading && (
          <div className="flex justify-center pt-2">
            <PremiumButton
              type="button"
              variant="secondary"
              onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
              className="px-6 py-2.5 text-xs"
            >
              Load More Items ({items.length - visibleCount} remaining)
            </PremiumButton>
          </div>
        )}
      </div>
    </AppShell>
  );
};
