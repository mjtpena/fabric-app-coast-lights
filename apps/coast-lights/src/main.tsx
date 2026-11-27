import { Anchor, Compass, FileBarChart2, Info, Lamp, Lock } from 'lucide-react';
import { mountApp } from '@x10/shared/runtime';

import { App } from './App';
import { config } from './app.config';
import './index.css';

const icons: Record<string, React.ReactNode> = {
  '/': <Compass size={16} />,
  '/lamp-room': <Lamp size={16} />,
  '/buoys': <Anchor size={16} />,
  '/chest': <Lock size={16} />,
  '/chart-room': <FileBarChart2 size={16} />,
  '/about': <Info size={16} />,
};

mountApp(
  {
    ...config,
    nav: config.nav.map((item) => ({ ...item, icon: icons[item.to] })),
  },
  <App />,
);
