"use client";

import Link from "next/link";
import { ArrowRight, Sparkles, HeartHandshake, ShieldCheck } from "lucide-react";
import { useAdminStore } from "@/lib/store/adminStore";
import { DEFAULT_ABOUT_PAGE } from "@/lib/default-data";
import { useHydrated } from "@/lib/useHydrated";

const VALUE_ICONS = [Sparkles, ShieldCheck, HeartHandshake];

export default function AboutPage() {
  const mounted = useHydrated();
  const storedAbout = useAdminStore((s) => s.settings?.aboutPage);
  const about = mounted && storedAbout ? { ...DEFAULT_ABOUT_PAGE, ...storedAbout } : DEFAULT_ABOUT_PAGE;

  const paragraphsTop = about.paragraphsTop?.length ? about.paragraphsTop : DEFAULT_ABOUT_PAGE.paragraphsTop;
  const paragraphsBottom = about.paragraphsBottom?.length ? about.paragraphsBottom : DEFAULT_ABOUT_PAGE.paragraphsBottom;
  const values = about.values?.length ? about.values : DEFAULT_ABOUT_PAGE.values;

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-20">
      {/* Intro */}
      <div className="text-center mb-14">
        {about.hindiSubtitle && (
          <span className="font-hindi text-sm text-[#6B1F2E] block mb-2">
            {about.hindiSubtitle}
          </span>
        )}
        <h1 className="font-display text-4xl sm:text-5xl text-[#1E1A1A] font-normal tracking-tight mb-4">
          {about.title}
        </h1>
        {about.tagline && (
          <p className="font-display italic text-lg sm:text-xl text-[#6B1F2E]">
            {about.tagline}
          </p>
        )}
      </div>

      {/* Visual Editorial Image */}
      {about.heroImage && (
        <div className="relative rounded-sm overflow-hidden aspect-[16/9] mb-14 shadow-sm">
          <img
            src={about.heroImage}
            alt={about.heroImageAlt || about.title}
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#4A0612]/70 via-transparent to-transparent" />
          {about.heroBadge && (
            <div className="absolute bottom-6 left-6 text-white">
              <span className="text-xs uppercase tracking-widest font-sans font-semibold">
                {about.heroBadge}
              </span>
            </div>
          )}
        </div>
      )}

      {/* Story Text */}
      <div className="space-y-6 text-sm sm:text-base text-[#1E1A1A]/80 font-sans leading-relaxed">
        {paragraphsTop.map((para, idx) => (
          <p key={idx}>{para}</p>
        ))}

        {(about.highlightTitle || about.highlightBody) && (
          <div className="p-6 bg-white rounded-sm border border-[#4A0612]/10 my-8">
            {about.highlightTitle && (
              <h3 className="font-display text-2xl text-[#1E1A1A] mb-2">
                {about.highlightTitle}
              </h3>
            )}
            {about.highlightBody && (
              <p className="text-sm text-[#1E1A1A]/70 leading-relaxed">
                {about.highlightBody}
              </p>
            )}
          </div>
        )}

        {paragraphsBottom.map((para, idx) => (
          <p key={idx}>{para}</p>
        ))}
      </div>

      {/* Values Grid */}
      {values.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 my-14 pt-8 border-t border-[#4A0612]/10">
          {values.map((val, idx) => {
            const Icon = VALUE_ICONS[idx % VALUE_ICONS.length];
            return (
              <div key={idx} className="p-5 bg-white rounded-sm border border-[#4A0612]/10">
                <Icon className="w-5 h-5 text-[#6B1F2E] mb-2" />
                <h4 className="font-display text-lg text-[#1E1A1A] mb-1">{val.title}</h4>
                <p className="text-xs text-[#1E1A1A]/60 leading-relaxed">
                  {val.description}
                </p>
              </div>
            );
          })}
        </div>
      )}

      {/* CTA */}
      {about.ctaText && (
        <div className="text-center pt-6">
          <Link
            href={about.ctaLink || "/shop"}
            className="inline-flex items-center gap-2 px-8 py-3.5 bg-[#4A0612] hover:bg-[#6B1F2E] text-[#FCEDEA] text-xs font-semibold uppercase tracking-widest rounded-sm transition-colors"
          >
            <span>{about.ctaText}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      )}
    </div>
  );
}
