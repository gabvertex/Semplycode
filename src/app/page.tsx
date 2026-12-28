'use client';

import dynamic from "next/dynamic";
import { Suspense } from "react";
import Navbar from "./components/Navbar";
import Hero from "./components/Hero";

const belowFoldLoaders = {
  HowItWorks: dynamic(() => import("./components/HowItWorks"), { ssr: true }),
  Features: dynamic(() => import("./components/Features"), { ssr: true }),
  Pricing: dynamic(() => import("./components/Pricing"), { ssr: true }),
  ExtensionSection: dynamic(() => import("./components/ExtensionSection"), { ssr: true }),
  FAQ: dynamic(() => import("./components/FAQ"), { ssr: true }),
  Footer: dynamic(() => import("./components/Footer"), { ssr: true }),
};

const { HowItWorks: HowItWorksLazy, Features: FeaturesLazy, Pricing: PricingLazy, ExtensionSection: ExtensionSectionLazy, FAQ: FaqLazy, Footer: FooterLazy } = belowFoldLoaders;

const DemoSection = dynamic(() => import("./components/Demo"), {
  ssr: false,
  // Spazio riservato della stessa altezza, così la pagina non salta quando la demo arriva.
  loading: () => <div className="h-[400px] xs:h-[500px] md:h-[600px] w-full rounded-2xl border border-rule bg-raised" />,
});

export default function Home() {
  return (
    <div className="flex flex-col min-h-screen font-sans bg-page text-ink overflow-x-hidden">
      <Navbar />

      <div className="grow">
        <Hero />

        <HowItWorksLazy />

        <Suspense fallback={null}>
          <div
            id="demo"
            className="scroll-mt-16 container mx-auto max-w-7xl 2xl:max-w-screen-2xl 3xl:max-w-[1720px] 4xl:max-w-[1920px]"
          >
            <DemoSection />
          </div>
        </Suspense>

        <FeaturesLazy />
        <ExtensionSectionLazy />
        <PricingLazy />
        <FaqLazy />
      </div>

      <FooterLazy />
    </div>
  );
}


