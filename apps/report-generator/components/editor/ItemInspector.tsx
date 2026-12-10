import React from 'react';
import type { ItemMarker, ItemSurfaceColors } from '../../lib/vastu-engine/report-v2.types';
import { AVAILABLE_SURFACE_COLORS } from './item-editor-utils';

export interface ItemInspectorProps {
  item: ItemMarker;
  onUpdateItem: (updated: ItemMarker) => void;
  onDeleteItem: (id: string) => void;
  onClose: () => void;
}

export const ItemInspector: React.FC<ItemInspectorProps> = ({
  item,
  onUpdateItem,
  onDeleteItem,
  onClose,
}) => {
  const colors: ItemSurfaceColors = item.colors || {};

  const handleColorChange = (surface: keyof ItemSurfaceColors, value: string) => {
    const updatedColors = { ...colors, [surface]: value || undefined };
    onUpdateItem({
      ...item,
      colors: updatedColors,
    });
  };

  return (
    <div className="absolute right-4 top-20 z-30 w-80 bg-white/95 backdrop-blur-md rounded-2xl border border-[#A8A8A8]/30 shadow-2xl p-4 text-[#0F172A] text-xs">
      {/* Header */}
      <div className="flex items-center justify-between pb-3 border-b border-[#A8A8A8]/20">
        <div className="flex items-center gap-2">
          <span className="w-7 h-7 rounded-full bg-orange-600 text-white flex items-center justify-center font-bold text-xs shadow-sm">
            {item.badge}
          </span>
          <div>
            <h4 className="font-bold text-sm text-[#0F172A]">{item.label}</h4>
            <span className="text-[10px] text-[#717889] uppercase font-semibold">
              {item.itemType} · {item.geometry.type}
            </span>
          </div>
        </div>
        <button
          onClick={onClose}
          className="text-[#717889] hover:text-[#0F172A] font-bold text-base px-2 py-0.5 rounded cursor-pointer"
        >
          ✕
        </button>
      </div>

      {/* Basic fields */}
      <div className="py-3 space-y-2.5">
        <div>
          <label className="block text-[11px] font-semibold text-[#717889] mb-1">
            Display Label
          </label>
          <input
            type="text"
            value={item.label}
            onChange={e => onUpdateItem({ ...item, label: e.target.value })}
            className="w-full bg-[#FFFBF5] border border-[#A8A8A8]/30 rounded-lg px-2.5 py-1.5 text-xs text-[#0F172A] focus:outline-none focus:border-[#EA580C]"
          />
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-[#717889] mb-1">
            Badge Code
          </label>
          <input
            type="text"
            value={item.badge}
            onChange={e => onUpdateItem({ ...item, badge: e.target.value })}
            className="w-24 bg-[#FFFBF5] border border-[#A8A8A8]/30 rounded-lg px-2.5 py-1.5 text-xs text-[#0F172A] font-bold focus:outline-none focus:border-[#EA580C]"
          />
        </div>

        {/* Surface Colors (Wall, Ceiling, Floor, Countertop) */}
        <div className="pt-2 border-t border-[#A8A8A8]/20">
          <h5 className="font-bold text-[11px] text-[#0F172A] mb-2 flex items-center gap-1">
            <span>🎨</span> Surface Color Tags (Report v2)
          </h5>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[10px] text-[#717889] mb-1">Wall Color</label>
              <select
                value={colors.wall || ''}
                onChange={e => handleColorChange('wall', e.target.value)}
                className="w-full bg-[#FFFBF5] border border-[#A8A8A8]/30 rounded px-2 py-1 text-[11px] focus:outline-none focus:border-[#EA580C]"
              >
                <option value="">(None / Unset)</option>
                {AVAILABLE_SURFACE_COLORS.map(c => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[10px] text-[#717889] mb-1">Ceiling Color</label>
              <select
                value={colors.ceiling || ''}
                onChange={e => handleColorChange('ceiling', e.target.value)}
                className="w-full bg-[#FFFBF5] border border-[#A8A8A8]/30 rounded px-2 py-1 text-[11px] focus:outline-none focus:border-[#EA580C]"
              >
                <option value="">(None / Unset)</option>
                {AVAILABLE_SURFACE_COLORS.map(c => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[10px] text-[#717889] mb-1">Floor Color</label>
              <select
                value={colors.floor || ''}
                onChange={e => handleColorChange('floor', e.target.value)}
                className="w-full bg-[#FFFBF5] border border-[#A8A8A8]/30 rounded px-2 py-1 text-[11px] focus:outline-none focus:border-[#EA580C]"
              >
                <option value="">(None / Unset)</option>
                {AVAILABLE_SURFACE_COLORS.map(c => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[10px] text-[#717889] mb-1">Counter Top</label>
              <select
                value={colors.counterTop || ''}
                onChange={e => handleColorChange('counterTop', e.target.value)}
                className="w-full bg-[#FFFBF5] border border-[#A8A8A8]/30 rounded px-2 py-1 text-[11px] focus:outline-none focus:border-[#EA580C]"
              >
                <option value="">(None / Unset)</option>
                {AVAILABLE_SURFACE_COLORS.map(c => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      </div>

      {/* Footer Actions */}
      <div className="pt-3 border-t border-[#A8A8A8]/20 flex justify-between items-center">
        <button
          onClick={() => onDeleteItem(item.id)}
          className="text-[#B91C1C] hover:text-[#5c151f] font-semibold text-[11px] flex items-center gap-1 cursor-pointer"
        >
          <span>🗑️</span> Delete Item
        </button>
        <button
          onClick={onClose}
          className="px-3 py-1 bg-orange-600 hover:bg-orange-700 text-white rounded font-bold text-xs shadow-sm cursor-pointer"
        >
          Done
        </button>
      </div>
    </div>
  );
};
