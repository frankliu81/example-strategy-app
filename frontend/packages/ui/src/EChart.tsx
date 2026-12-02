import * as echarts from 'echarts';
import { useEffect, useRef } from 'react';
import { chartColors } from './theme';

/** The one way to draw a chart (frontend.md): consistent styling, resizes with the window. */
export function EChart({ option, height = 300 }: { option: echarts.EChartsOption; height?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const chart = echarts.init(ref.current!);
    chart.setOption({ color: chartColors, grid: { left: 40, right: 16, top: 24, bottom: 32 }, ...option });
    const resize = () => chart.resize();
    window.addEventListener('resize', resize);
    return () => {
      window.removeEventListener('resize', resize);
      chart.dispose();
    };
  }, [option]);
  return <div ref={ref} style={{ width: '100%', height }} />;
}
