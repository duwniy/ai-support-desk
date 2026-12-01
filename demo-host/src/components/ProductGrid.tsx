import { ArrowRight, Heart, ShoppingCart, Star } from 'lucide-react';
import { ProductItem } from '../data/products';

interface ProductGridProps {
  products: ProductItem[];
  favoriteIds: string[];
  onToggleFavorite: (id: string) => void;
  onAddToCart: (product: ProductItem) => void;
  onResetFilters: () => void;
  hasActiveFilters: boolean;
}

export function ProductGrid({
  products,
  favoriteIds,
  onToggleFavorite,
  onAddToCart,
  onResetFilters,
  hasActiveFilters,
}: ProductGridProps) {
  return (
    <section id="popular-products" className="scroll-mt-24">
      <div className="mb-5 flex items-center justify-between">
        <h2 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
          Популярные товары
        </h2>
        <button
          type="button"
          onClick={onResetFilters}
          className="inline-flex items-center gap-1 text-sm font-semibold text-[#6347F5] transition hover:text-[#5236E0]"
        >
          <span>{hasActiveFilters ? 'Сбросить фильтр' : 'Смотреть все'}</span>
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>

      {products.length === 0 ? (
        <div className="rounded-2xl border border-[#EFEFEF] bg-[#F3F4F6]/50 py-14 text-center">
          <p className="text-sm font-medium text-slate-600">
            По вашему запросу товары не найдены.
          </p>
          <button
            type="button"
            onClick={onResetFilters}
            className="mt-3 rounded-full bg-[#6347F5] px-4 py-2 text-xs font-semibold text-white hover:bg-[#5236E0]"
          >
            Показать все товары
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
          {products.map((product) => {
            const isFav = favoriteIds.includes(product.id);
            const isHit = product.badge.variant === 'hit';

            return (
              <article
                key={product.id}
                className="group flex flex-col rounded-2xl border border-[#EFEFEF] bg-white p-4 transition hover:border-slate-200 hover:shadow-md"
              >
                {/* Image container with top-left badge & top-right heart */}
                <div className="relative mb-3 flex h-44 items-center justify-center rounded-xl bg-[#F3F4F6]/55 p-3">
                  <span
                    className={`absolute left-2.5 top-2.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                      isHit
                        ? 'bg-[#E0E7FF] text-[#4F46E5]'
                        : 'bg-[#DCFCE7] text-[#15803D]'
                    }`}
                  >
                    {product.badge.label}
                  </span>

                  <button
                    type="button"
                    onClick={() => onToggleFavorite(product.id)}
                    aria-label={isFav ? 'Убрать из избранного' : 'В избранное'}
                    className="absolute right-2.5 top-2.5 flex h-8 w-8 items-center justify-center rounded-full bg-white/90 text-slate-500 shadow-sm transition hover:scale-105 hover:text-rose-500"
                  >
                    <Heart
                      className={`h-4 w-4 ${isFav ? 'fill-rose-500 text-rose-500' : ''}`}
                    />
                  </button>

                  <img
                    src={product.image}
                    alt={product.title}
                    className="h-32 w-32 object-contain transition duration-300 group-hover:scale-105"
                  />
                </div>

                {/* Price row */}
                <div className="flex items-baseline gap-2">
                  <span className="text-base font-extrabold text-slate-900">{product.price}</span>
                  {product.oldPrice && (
                    <span className="text-xs text-slate-400 line-through">{product.oldPrice}</span>
                  )}
                </div>

                {/* 2-line title */}
                <h3 className="mt-1.5 line-clamp-2 min-h-[2.5rem] text-sm font-medium leading-snug text-slate-800">
                  {product.title}
                </h3>

                {/* Rating */}
                <div className="mt-2 flex items-center gap-1 text-xs text-slate-500">
                  <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                  <span className="font-semibold text-slate-700">{product.rating}</span>
                  <span>({product.reviews})</span>
                </div>

                {/* Add to Cart button */}
                <button
                  type="button"
                  onClick={() => onAddToCart(product)}
                  className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#6347F5] px-3 py-2.5 text-sm font-semibold text-white transition hover:bg-[#5236E0] active:scale-[0.99]"
                >
                  <ShoppingCart className="h-4 w-4" />
                  <span>В корзину</span>
                </button>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
