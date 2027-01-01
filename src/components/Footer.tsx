import {Mail, MapPin, MessageCircle, Phone} from 'lucide-react';
import {useAuth} from '../context/AuthContext';
import {ZMC_CONTACT, ZMC_IMAGES} from '../lib/constants';
import type {AppRoute} from './Navbar';

interface FooterProps {
  onNavigate: (route: AppRoute) => void;
}

export function Footer({onNavigate}: FooterProps) {
  const {cms} = useAuth();
  return (
    <footer className="zmc-footer border-t border-zmc-line pb-20 md:pb-0">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-4">
          <div className="md:col-span-2">
            <div className="flex items-center gap-3">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-white p-1">
                <img
                  src={ZMC_IMAGES.logo}
                  alt="Zimbabwe Maids Centre logo"
                  className="h-full w-full rounded-full object-contain"
                />
              </div>
              <div className="font-display text-xl font-bold tracking-tight">
                Zimbabwe Maids Centre
              </div>
            </div>
            <p className="mt-3 max-w-md text-sm text-gray-300 leading-relaxed">
              {cms.footerTagline ||
                'Your Number 1 Online Placement Agency. Over 10 years connecting Zimbabwean households, companies, lodges, and hotels with screened domestic workers and trusted home service providers.'}
            </p>
            <div className="mt-5 flex flex-wrap gap-2.5">
              <a
                href={`https://wa.me/${ZMC_CONTACT.whatsappPrimary}?text=Hello%20Zimbabwe%20Maids%20Centre`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-lg bg-zmc-green px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-zmc-green-hover"
              >
                <MessageCircle className="h-4 w-4" aria-hidden="true" />
                WhatsApp {ZMC_CONTACT.phoneLocal}
              </a>
              <a
                href={`https://wa.me/${ZMC_CONTACT.whatsappSecondary}?text=Hello%20Zimbabwe%20Maids%20Centre`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-lg border border-zmc-green bg-transparent px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-zmc-green"
              >
                <MessageCircle className="h-4 w-4" aria-hidden="true" />
                WhatsApp {ZMC_CONTACT.whatsappSecondaryLocal}
              </a>
            </div>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-white">Company &amp; Platform</h3>
            <ul className="mt-3 space-y-2 text-sm text-gray-300">
              {[
                {id: 'workers', label: 'Find Domestic Workers'},
                {id: 'jobs', label: 'Find Jobs'},
                {id: 'post-job', label: 'Post a Job'},
                {id: 'services', label: 'ZMC Home Services'},
                {id: 'how-it-works', label: 'How It Works'},
                {id: 'about', label: 'About'},
                {id: 'contact', label: 'Contact'},
              ].map((link) => (
                <li key={link.id}>
                  <button
                    type="button"
                    onClick={() => {
                      onNavigate(link.id as AppRoute);
                      window.scrollTo({top: 0, behavior: 'smooth'});
                    }}
                    className="transition-colors hover:text-zmc-orange cursor-pointer"
                  >
                    {link.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-white">Contact</h3>
            <ul className="mt-3 space-y-2.5 text-sm text-gray-300">
              <li className="flex items-start gap-2">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-zmc-orange" aria-hidden="true" />
                <span>{cms.contactAddress}</span>
              </li>
              <li className="flex items-start gap-2">
                <Phone className="mt-0.5 h-4 w-4 shrink-0 text-zmc-orange" aria-hidden="true" />
                <div className="flex flex-col gap-0.5 tabular-nums">
                  <a href={`tel:${ZMC_CONTACT.phoneTel}`} className="hover:text-zmc-orange transition-colors">
                    {ZMC_CONTACT.phone}
                  </a>
                  <a
                    href={`https://wa.me/${ZMC_CONTACT.whatsappSecondary}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:text-zmc-orange transition-colors"
                  >
                    {ZMC_CONTACT.whatsappSecondaryDisplay} (WhatsApp)
                  </a>
                </div>
              </li>
              <li className="flex items-center gap-2">
                <Mail className="h-4 w-4 shrink-0 text-zmc-orange" aria-hidden="true" />
                <span>{cms.contactEmail}</span>
              </li>
              <li className="text-xs text-gray-400 pt-1">{cms.contactHours}</li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-start justify-between gap-3 border-t border-gray-800 pt-6 text-xs text-gray-400 sm:flex-row sm:items-center">
          <p>© {new Date().getFullYear()} Zimbabwe Maids Centre. All rights reserved.</p>
          <p>Harare · Bulawayo · Mutare · Gweru · Masvingo · Nationwide</p>
        </div>
      </div>
    </footer>
  );
}
