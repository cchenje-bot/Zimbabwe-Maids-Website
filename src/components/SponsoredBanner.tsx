import {useEffect, useState} from 'react';
import {ExternalLink} from 'lucide-react';
import {collection, getDocs, limit, query, where} from 'firebase/firestore';
import {db} from '../lib/firebase';
import {safeExternalUrl} from '../lib/constants';
import type {AdBanner} from '../types/zmc';

interface SponsoredBannerProps {
  slot: AdBanner['slot'];
}

export function SponsoredBanner({slot}: SponsoredBannerProps) {
  const [ads, setAds] = useState<AdBanner[]>([]);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const snap = await getDocs(
          query(collection(db, 'ads'), where('active', '==', true), limit(10)),
        );
        if (!active) return;
        const rows = snap.docs
          .map((d) => ({id: d.id, ...d.data()}) as AdBanner)
          .filter((ad) => ad.slot === slot);
        setAds(rows);
      } catch {
        if (active) setAds([]);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [slot]);

  if (ads.length === 0) return null;

  return (
    <div className="mt-5 grid grid-cols-1 gap-3">
      {ads.map((ad) => (
        <div
          key={ad.id}
          className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-zmc-line bg-zmc-orange-soft/60 px-5 py-3.5"
        >
          <div className="max-w-2xl">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-zmc-orange">
              Sponsored · {ad.sponsor}
            </div>
            <div className="font-display text-base font-bold text-zmc-ink">{ad.title}</div>
            {ad.description && (
              <p className="mt-0.5 text-xs text-zmc-ink-secondary">{ad.description}</p>
            )}
          </div>
          <a
            href={safeExternalUrl(ad.targetUrl)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-zmc-orange px-4 py-2 text-xs font-semibold text-white hover:bg-zmc-orange-hover"
          >
            {ad.ctaLabel}
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>
      ))}
    </div>
  );
}
