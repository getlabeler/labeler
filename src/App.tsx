import { useState } from 'react';
import { Header } from './components/Header';
import { SearchInput } from './components/molecules/SearchInput';
import { ConfigurationCard } from './components/organisms/ConfigurationCard';

interface ConfigItem {
  id: string;
  name: string;
  pattern: string;
  order: number;
  isMatch: boolean;
  isWinning: boolean;
  isShadowed?: boolean;
  shadowedBy?: number;
  actions: Array<{
    type: 'banner' | 'border' | 'ribbon' | 'tab-title';
    isConditional?: boolean;
    result?: boolean;
  }>;
}

export function App() {
  const [searchQuery, setSearchQuery] = useState('');
  const [configs] = useState<ConfigItem[]>([
    {
      id: 'config-1',
      name: 'Prod K8s Cluster Labeler',
      pattern: 'prefix: prod-us-east-cluster.internal.k8s.io',
      order: 1,
      isMatch: true,
      isWinning: true,
      actions: [
        { type: 'banner', isConditional: false, result: true },
        { type: 'border', isConditional: true, result: true },
      ],
    },
    {
      id: 'config-2',
      name: 'General Internal K8s Catch-All',
      pattern: 'prefix: *.internal.k8s.io',
      order: 2,
      isMatch: true,
      isWinning: false,
      isShadowed: true,
      shadowedBy: 1,
      actions: [
        { type: 'banner', isConditional: false },
        { type: 'tab-title', isConditional: false },
      ],
    },
    {
      id: 'config-3',
      name: 'Staging Environment Banner',
      pattern: 'regex: ^staging-[a-z0-9]+\\.net',
      order: 3,
      isMatch: false,
      isWinning: false,
      actions: [
        { type: 'banner', isConditional: true, result: true },
        { type: 'ribbon', isConditional: false },
      ],
    },
  ]);

  const filtered = configs.filter(
    (c) =>
      c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.pattern.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const activeConfigs = filtered.filter((c) => c.isMatch);
  const otherConfigs = filtered.filter((c) => !c.isMatch);

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <Header
        onManageClick={() => console.log('Navigate to Manage')}
        onAddClick={() => console.log('Navigate to Add')}
      />

      <main style={{ padding: '12px 16px', flex: 1 }}>
        <div style={{ marginBottom: '12px' }}>
          <SearchInput
            value={searchQuery}
            onChange={setSearchQuery}
            onClear={() => setSearchQuery('')}
            placeholder="Search rules or domain..."
          />
        </div>

        {/* Active on this tab */}
        <div
          style={{
            fontSize: '11px',
            fontWeight: 700,
            color: 'var(--text-dim)',
            textTransform: 'uppercase',
            marginBottom: '8px',
            display: 'flex',
            justifyContent: 'space-between',
          }}
        >
          <span>Active on this tab</span>
          <span>{activeConfigs.length} Active</span>
        </div>

        {activeConfigs.map((c) => (
          <ConfigurationCard
            key={c.id}
            {...c}
            onClick={(id) => console.log('Clicked config', id)}
          />
        ))}

        {/* Other Configurations */}
        <div
          style={{
            fontSize: '11px',
            fontWeight: 700,
            color: 'var(--text-dim)',
            textTransform: 'uppercase',
            margin: '16px 0 8px 0',
            display: 'flex',
            justifyContent: 'space-between',
          }}
        >
          <span>Other Configurations</span>
          <span>{otherConfigs.length} Stored</span>
        </div>

        {otherConfigs.map((c) => (
          <ConfigurationCard
            key={c.id}
            {...c}
            onClick={(id) => console.log('Clicked config', id)}
          />
        ))}
      </main>
    </div>
  );
}

export default App;
