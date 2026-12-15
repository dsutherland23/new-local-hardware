import Link from "next/link";
import { Clock, Mail, MapPin, Phone, ShieldCheck, Wrench } from "lucide-react";
import { BusinessProfileSettings } from "@/lib/settings";

export function SiteFooter({ business }: { business: BusinessProfileSettings }) {
  return (
    <footer className="mt-16 border-t-4 border-emerald-700 bg-blue-950 text-blue-100">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-2 lg:grid-cols-4">
        {/* Company Info */}
        <div>
          <div className="flex items-center gap-2.5 text-white">
            {business.logoUrl ? (
              <img
                src={business.logoUrl}
                alt={`${business.storeName} logo`}
                className="h-9 w-auto max-w-[130px] rounded bg-white/95 p-1 object-contain"
              />
            ) : (
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-700 text-yellow-400">
                <Wrench className="h-5 w-5" />
              </div>
            )}
            <span className="text-lg font-bold">{business.storeName}</span>
          </div>
          <p className="mt-3 text-sm leading-relaxed text-blue-200/80">{business.tagline}</p>
          <ul className="mt-4 space-y-2 text-sm">
            <li className="flex items-start gap-2">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-yellow-400" />
              <span>{business.address}</span>
            </li>
            <li className="flex items-center gap-2">
              <Phone className="h-4 w-4 shrink-0 text-yellow-400" />
              <span>{business.phone}</span>
            </li>
            <li className="flex items-center gap-2">
              <Mail className="h-4 w-4 shrink-0 text-yellow-400" />
              <span>{business.email}</span>
            </li>
            <li className="flex items-start gap-2">
              <Clock className="mt-0.5 h-4 w-4 shrink-0 text-yellow-400" />
              <span>{business.openingHours}</span>
            </li>
          </ul>
        </div>

        {/* Shopping Links */}
        <div>
          <h3 className="text-sm font-semibold uppercase tracking-wider text-white">Shop</h3>
          <ul className="mt-4 space-y-2.5 text-sm">
            <li><Link href="/shop" className="hover:text-amber-400">All Products</Link></li>
            <li><Link href="/category/building-materials" className="hover:text-amber-400">Building Materials</Link></li>
            <li><Link href="/category/lumber-and-plywood" className="hover:text-amber-400">Lumber &amp; Plywood</Link></li>
            <li><Link href="/category/tools-and-equipment" className="hover:text-amber-400">Tools &amp; Equipment</Link></li>
            <li><Link href="/category/plumbing" className="hover:text-amber-400">Plumbing</Link></li>
            <li><Link href="/category/electrical" className="hover:text-amber-400">Electrical</Link></li>
            <li><Link href="/specials" className="hover:text-amber-400">Specials &amp; Clearance</Link></li>
            <li><Link href="/brands" className="hover:text-amber-400">Brands</Link></li>
          </ul>
        </div>

        {/* Customer Service */}
        <div>
          <h3 className="text-sm font-semibold uppercase tracking-wider text-white">Customer Service</h3>
          <ul className="mt-4 space-y-2.5 text-sm">
            <li><Link href="/account" className="hover:text-amber-400">My Account</Link></li>
            <li><Link href="/track-order" className="hover:text-amber-400">Track Your Order</Link></li>
            <li><Link href="/pages/about-us" className="hover:text-amber-400">About Us</Link></li>
            <li><Link href="/contact" className="hover:text-amber-400">Contact Us</Link></li>
            <li><Link href="/pages/faq" className="hover:text-amber-400">Frequently Asked Questions</Link></li>
          </ul>
        </div>

        {/* Policies & Payments */}
        <div>
          <h3 className="text-sm font-semibold uppercase tracking-wider text-white">Policies &amp; Payments</h3>
          <ul className="mt-4 space-y-2.5 text-sm">
            <li><Link href="/pages/delivery-and-collection-policy" className="hover:text-amber-400">Delivery &amp; Collection Policy</Link></li>
            <li><Link href="/pages/return-and-refund-policy" className="hover:text-amber-400">Return &amp; Refund Policy</Link></li>
            <li><Link href="/pages/privacy-policy" className="hover:text-amber-400">Privacy Policy</Link></li>
            <li><Link href="/pages/terms-and-conditions" className="hover:text-amber-400">Terms &amp; Conditions</Link></li>
          </ul>
          <div className="mt-6 rounded-lg border border-blue-900 bg-blue-900/50 p-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-white">
              <ShieldCheck className="h-4 w-4 text-yellow-400" />
              <span>Accepted Payments (JMD)</span>
            </div>
            <p className="mt-1.5 text-xs text-blue-200">
              Visa / Mastercard Debit &amp; Credit • Local Bank Transfer • Pay on Pickup
            </p>
          </div>
        </div>
      </div>

      <div className="border-t border-blue-900 px-4 py-5 text-center text-xs text-blue-200/80">
        <p>
          © {new Date().getFullYear()} {business.legalName.replace(/\.+$/, "")}. All rights reserved. All prices in Jamaican Dollars (JMD).
        </p>
      </div>
    </footer>
  );
}
