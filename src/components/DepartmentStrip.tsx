"use client";

import React, { useRef } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";

export interface DeptItem {
  id: string;
  name: string;
  slug: string;
  description: string;
  product_count: number;
}

export function DepartmentStrip({ categories }: { categories: DeptItem[] }) {
  const scrollerRef = useRef<HTMLDivElement>(null);

  const scrollByAmount = (delta: number) => {
    scrollerRef.current?.scrollBy({ left: delta, behavior: "smooth" });
  };

  return (
    <section className="mx-auto max-w-7xl px-4 pt-8 sm:px-6 sm:pt-12">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 sm:text-2xl">Shop by Department</h2>
          <p className="mt-0.5 hidden text-sm text-slate-600 sm:block">
            Browse essential hardware, tools, and building supplies in stock.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {/* Mobile scroll buttons so narrow windows & touch users can scroll effortlessly */}
          <div className="flex items-center gap-1 sm:hidden">
            <button
              type="button"
              onClick={() => scrollByAmount(-220)}
              aria-label="Scroll departments left"
              className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-slate-300 bg-white text-blue-950 active:bg-slate-100"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => scrollByAmount(220)}
              aria-label="Scroll departments right"
              className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-slate-300 bg-white text-blue-950 active:bg-slate-100"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          <Link
            href="/shop"
            className="shrink-0 text-xs font-semibold text-emerald-800 hover:text-blue-900 sm:text-sm"
          >
            View All →
          </Link>
        </div>
      </div>

      <div
        ref={scrollerRef}
        className="mt-4 flex snap-x snap-mandatory gap-2.5 overflow-x-auto pb-2 touch-pan-x overscroll-x-contain sm:mt-6 sm:grid sm:grid-cols-3 sm:gap-3 sm:overflow-visible sm:pb-0 lg:grid-cols-5"
        style={{ WebkitOverflowScrolling: "touch" }}
      >
        {categories.map((cat) => (
          <Link
            key={cat.id}
            href={`/category/${cat.slug}`}
            className="group flex w-40 shrink-0 snap-start flex-col justify-between rounded-xl border border-slate-200 border-t-4 border-t-emerald-700 bg-white p-3 transition hover:border-blue-800 hover:shadow-md sm:w-auto sm:p-4"
          >
            <div>
              <h3 className="text-xs font-bold text-blue-950 group-hover:text-emerald-800 sm:text-sm">
                {cat.name}
              </h3>
              <p className="mt-1 hidden line-clamp-2 text-xs text-slate-500 sm:block">
                {cat.description}
              </p>
            </div>
            <span className="mt-2 text-[11px] font-bold text-emerald-700 sm:mt-3 sm:text-xs">
              {cat.product_count} {cat.product_count === 1 ? "item" : "items"} →
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}
