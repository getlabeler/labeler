import type { Meta, StoryObj } from '@storybook/react';
import React from 'react';
import { GearWrenchIcon, TrashIcon } from './Icons';

const meta: Meta = {
  title: 'Atoms/Icons',
  tags: ['autodocs'],
  parameters: {
    layout: 'padded',
  },
};

export default meta;

export const AllIcons: StoryObj = {
  render: () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      <div>
        <h4 style={{ margin: '0 0 12px 0', fontSize: '14px', color: 'var(--text-main)' }}>
          Edit Icon (Gear with Wrench) & Delete Icon (Trash Can)
        </h4>
        <div style={{ display: 'flex', gap: '16px', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '8px 12px', border: '1px solid var(--border-card)', borderRadius: '6px' }}>
            <GearWrenchIcon size={16} />
            <span style={{ fontSize: '13px' }}>Edit (Gear with Wrench)</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '8px 12px', border: '1px solid var(--border-card)', borderRadius: '6px', color: 'var(--danger-color)' }}>
            <TrashIcon size={16} />
            <span style={{ fontSize: '13px' }}>Delete (Trash Can)</span>
          </div>
        </div>
      </div>

      <div>
        <h4 style={{ margin: '0 0 12px 0', fontSize: '14px', color: 'var(--text-main)' }}>
          Sizes
        </h4>
        <div style={{ display: 'flex', gap: '16px', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <GearWrenchIcon size={12} />
            <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>12px</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <GearWrenchIcon size={14} />
            <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>14px (default)</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <GearWrenchIcon size={18} />
            <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>18px</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <GearWrenchIcon size={24} />
            <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>24px</span>
          </div>
          <div style={{ width: '1px', height: '24px', background: 'var(--border-card)', margin: '0 8px' }} />
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--danger-color)' }}>
            <TrashIcon size={12} />
            <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>12px</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--danger-color)' }}>
            <TrashIcon size={14} />
            <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>14px (default)</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--danger-color)' }}>
            <TrashIcon size={18} />
            <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>18px</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--danger-color)' }}>
            <TrashIcon size={24} />
            <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>24px</span>
          </div>
        </div>
      </div>
    </div>
  ),
};

export const EditGearWithWrench: StoryObj = {
  render: () => (
    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
      <GearWrenchIcon size={20} />
      <span>Edit Action / Configuration</span>
    </div>
  ),
};

export const DeleteTrashCan: StoryObj = {
  render: () => (
    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--danger-color)' }}>
      <TrashIcon size={20} />
      <span>Delete Action / Configuration</span>
    </div>
  ),
};
