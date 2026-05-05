'use client';

import dynamic from 'next/dynamic';
import { Navbar } from '@/components/nav/Navbar';
import { Hero } from '@/components/sections/Hero';
import { About } from '@/components/sections/About';
import { ObjectDetection } from '@/components/sections/ObjectDetection';
import { HandSketching } from '@/components/sections/HandSketching';
import { GestureControl } from '@/components/sections/GestureControl';
import { AetherTouch } from '@/components/sections/AetherTouch';
import { Settings } from '@/components/sections/Settings';

// Three.js must be client-only — defer to avoid SSR window access
const ThreeBackground = dynamic(
  () => import('@/components/background/ThreeBackground').then((m) => m.ThreeBackground),
  { ssr: false },
);

export default function Home() {
  return (
    <>
      <ThreeBackground />
      <Navbar />
      <main>
        <Hero />
        <About />
        <ObjectDetection />
        <HandSketching />
        <GestureControl />
        <AetherTouch />
        <Settings />
      </main>
    </>
  );
}
