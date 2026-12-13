import type { Meta, StoryObj } from '@storybook/react';
import { fn, within, userEvent, expect } from '@storybook/test';
import type { Configuration } from '../../schema';
import { ImportExportView } from './ImportExportView';

const config = (id: string, name: string): Configuration => ({
  id,
  name,
  triggers: [{ type: 'host', pattern: `${id}.example.com` }],
  extractions: [],
  transformations: [],
  actions: [{ id: `act-${id}`, type: 'page-border', color: '#dc2626', width: 4 }],
});

const VALID_FILE = JSON.stringify(
  {
    schemaVersion: 1,
    metadata: { name: 'Exported Labeler Rules', updatedAt: '2026-11-24T10:00:00Z' },
    configurations: [config('cfg-dev', 'Dev banner'), config('cfg-qa', 'QA border')],
  },
  null,
  2,
);

const meta = {
  title: 'Organisms/ImportExportView',
  component: ImportExportView,
  tags: ['autodocs'],
  args: {
    exportableCount: 3,
    storedItemCount: 3,
    onBack: fn(),
    onExport: fn(),
    onImport: fn(),
  },
  parameters: {
    layout: 'padded',
  },
  decorators: [
    (Story) => (
      <div style={{ maxWidth: 420 }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ImportExportView>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** Storage holds 1 invalid item: export skips it, an import still replaces it. */
export const WithSkippedInvalidItems: Story = {
  args: {
    exportableCount: 3,
    storedItemCount: 4,
  },
};

export const NothingToExport: Story = {
  args: {
    exportableCount: 0,
    storedItemCount: 0,
  },
};

export const PastedJson: Story = {
  args: {
    initialText: VALID_FILE,
  },
};

export const InvalidJsonError: Story = {
  args: {
    initialText: '{"configurations": [unclosed',
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByTestId('btn-import'));
    await expect(canvas.getByTestId('import-error')).toHaveTextContent('The JSON is not valid');
    await expect(args.onImport).not.toHaveBeenCalled();
  },
};

export const InvalidItemError: Story = {
  args: {
    initialText: JSON.stringify(
      { schemaVersion: 1, configurations: [config('cfg-ok', 'Fine'), { name: 'No id' }] },
      null,
      2,
    ),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByTestId('btn-import'));
    await expect(canvas.getByTestId('import-error')).toHaveTextContent('1 item is not valid');
  },
};

/** Storage is empty, so a valid import is written without the confirmation dialog. */
export const ImportIntoEmptyStorage: Story = {
  args: {
    exportableCount: 0,
    storedItemCount: 0,
    initialText: VALID_FILE,
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByTestId('btn-import'));
    await expect(args.onImport).toHaveBeenCalledTimes(1);
  },
};

export const ConfirmReplace: Story = {
  args: {
    initialText: VALID_FILE,
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(canvas.getByTestId('btn-import'));
    await expect(body.getByTestId('dialog-confirm-import')).toHaveTextContent(
      'You have 3 configurations. This import deletes all of them and adds 2 configurations',
    );
    await expect(body.getByTestId('btn-confirm-cancel')).toHaveFocus();
    await expect(args.onImport).not.toHaveBeenCalled();
  },
};

export const CancelReplace: Story = {
  args: {
    initialText: VALID_FILE,
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(canvas.getByTestId('btn-import'));
    await userEvent.click(body.getByTestId('btn-confirm-cancel'));
    await expect(body.queryByTestId('dialog-confirm-import')).toBeNull();
    await expect(canvas.getByTestId('input-import-json')).toHaveValue(VALID_FILE);
    await expect(args.onImport).not.toHaveBeenCalled();
  },
};

/** The stored count is still being read: Import stays disabled. */
export const CountingStoredItems: Story = {
  args: {
    storedItemCount: null,
    initialText: VALID_FILE,
  },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByTestId('btn-import')).toBeDisabled();
  },
};

/** Only invalid items are stored: nothing to export, but the note still counts them. */
export const OnlyInvalidItemsStored: Story = {
  args: {
    exportableCount: 0,
    storedItemCount: 2,
  },
};

/** The storage write fails: the view stays open and shows the error. */
export const WriteFailure: Story = {
  args: {
    exportableCount: 0,
    storedItemCount: 0,
    initialText: VALID_FILE,
    onImport: fn(async () => {
      throw new Error('QUOTA_BYTES quota exceeded');
    }),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByTestId('btn-import'));
    await expect(await canvas.findByTestId('import-error')).toHaveTextContent(
      'The configurations could not be saved: QUOTA_BYTES quota exceeded',
    );
    await expect(canvas.getByTestId('input-import-json')).toHaveValue(VALID_FILE);
  },
};
