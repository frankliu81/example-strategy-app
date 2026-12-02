import { useApi } from '@app/module-sdk';
import { EChart, MessageCard } from '@app/ui';
import { Card, CardContent, CardHeader, CircularProgress } from '@mui/material';

const mocks = import.meta.glob('../mocks/*.json', { eager: true, import: 'default' });

export function SectorPage() {
  const { data, error } = useApi('/api/sector/summary', mocks);
  if (error) return <MessageCard title="Sector" message={error.message} />;
  if (!data) return <CircularProgress />;
  return (
    <Card>
      <CardHeader title={data.title} subheader={data.headline} />
      <CardContent>
        <EChart
          option={{
            tooltip: { trigger: 'axis' },
            xAxis: { type: 'category', data: data.series.map((p) => p.x) },
            yAxis: { type: 'value', scale: true },
            series: [{ type: 'line', data: data.series.map((p) => p.y), smooth: true }],
          }}
        />
      </CardContent>
    </Card>
  );
}
