import React, { useEffect, useState } from 'react';
import {
  Backpack,
  BookOpen,
  CreditCard,
  Headphones,
  Package,
  PenTool,
  Shirt,
  Trophy,
  Watch,
} from 'lucide-react';
import blueNotebookImg from '../../assets/images/item_blue_notebook_1796795757615.jpg';
import campusBackpackImg from '../../assets/images/item_campus_backpack_1796795758223.jpg';
import glassesKeysImg from '../../assets/images/item_glasses_keys_1796795758720.jpg';
import libraryStationeryImg from '../../assets/images/item_library_stationery_1796795757507.jpg';
import waterBottleImg from '../../assets/images/item_water_bottle_1796795757548.jpg';
import wirelessHeadphonesImg from '../../assets/images/item_wireless_headphones_1796795757753.jpg';

const BUNDLED_IMAGE_MAP: Record<string, string> = {
  '/src/assets/images/item_blue_notebook_1796795757615.jpg': blueNotebookImg,
  '/src/assets/images/item_campus_backpack_1796795758223.jpg': campusBackpackImg,
  '/src/assets/images/item_glasses_keys_1796795758720.jpg': glassesKeysImg,
  '/src/assets/images/item_library_stationery_1796795757507.jpg': libraryStationeryImg,
  '/src/assets/images/item_water_bottle_1796795757548.jpg': waterBottleImg,
  '/src/assets/images/item_wireless_headphones_1796795757753.jpg': wirelessHeadphonesImg,
  '/src/assets/images/notebook.jpg': blueNotebookImg,
  '/src/assets/images/calculator.jpg': libraryStationeryImg,
  '/src/assets/images/pencilcase.jpg': libraryStationeryImg,
  '/src/assets/images/headphones.jpg': wirelessHeadphonesImg,
  '/src/assets/images/bottle.jpg': waterBottleImg,
  '/src/assets/images/backpack.jpg': campusBackpackImg,
  '/src/assets/images/idcard.jpg': glassesKeysImg,
  '/src/assets/images/textbook.jpg': blueNotebookImg,
};

interface ItemThumbnailProps {
  src?: string;
  title: string;
  category: string;
  className?: string;
}

function getCategoryVisual(category: string): {
  gradient: string;
  iconColor: string;
  Icon: React.ComponentType<{ className?: string }>;
} {
  switch (category) {
    case 'Electronics':
      return {
        gradient: 'from-[#0D1326] via-[#171E3B] to-[#312E81]',
        iconColor: 'text-indigo-200',
        Icon: Headphones,
      };
    case 'Stationery':
      return {
        gradient: 'from-[#12162A] via-[#201D42] to-[#3730A3]',
        iconColor: 'text-[#E2C792]',
        Icon: PenTool,
      };
    case 'Bags':
      return {
        gradient: 'from-[#0A0F1D] via-[#18213D] to-[#27305A]',
        iconColor: 'text-indigo-200',
        Icon: Backpack,
      };
    case 'Documents & ID Cards':
      return {
        gradient: 'from-[#0C1420] via-[#13262E] to-[#1E3A5F]',
        iconColor: 'text-emerald-200',
        Icon: CreditCard,
      };
    case 'Clothing':
      return {
        gradient: 'from-[#14161F] via-[#1F2333] to-[#2D2A4A]',
        iconColor: 'text-slate-200',
        Icon: Shirt,
      };
    case 'Accessories':
      return {
        gradient: 'from-[#111424] via-[#1E223B] to-[#3B2E58]',
        iconColor: 'text-[#E2C792]',
        Icon: Watch,
      };
    case 'Books':
      return {
        gradient: 'from-[#0E1325] via-[#1B2246] to-[#312E81]',
        iconColor: 'text-indigo-100',
        Icon: BookOpen,
      };
    case 'Sports Equipment':
      return {
        gradient: 'from-[#0A1618] via-[#11262A] to-[#1A3548]',
        iconColor: 'text-emerald-200',
        Icon: Trophy,
      };
    default:
      return {
        gradient: 'from-[#0B101C] via-[#151D33] to-[#252B4D]',
        iconColor: 'text-indigo-200',
        Icon: Package,
      };
  }
}

export const ItemThumbnail: React.FC<ItemThumbnailProps> = ({
  src,
  title,
  category,
  className = '',
}) => {
  const resolvedSrc = src ? (BUNDLED_IMAGE_MAP[src] ?? src) : undefined;
  const [errored, setErrored] = useState(false);

  useEffect(() => {
    setErrored(false);
  }, [resolvedSrc]);

  if (resolvedSrc && !errored) {
    return (
      <img
        src={resolvedSrc}
        alt={title}
        referrerPolicy="no-referrer"
        loading="eager"
        decoding="sync"
        onError={() => setErrored(true)}
        className={`w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-105 ${className}`}
      />
    );
  }

  const { gradient, iconColor, Icon } = getCategoryVisual(category);
  return (
    <div
      className={`w-full h-full bg-gradient-to-br ${gradient} flex flex-col items-center justify-center p-4 text-center ${className}`}
      aria-label={`${title} (${category})`}
    >
      <div className="rounded-2xl bg-white/8 p-3.5 border border-white/12 mb-2 shadow-inner">
        <Icon className={`w-8 h-8 ${iconColor}`} />
      </div>
      <span className="text-xs font-medium text-slate-300 line-clamp-1 max-w-[90%]">
        {category}
      </span>
    </div>
  );
};
