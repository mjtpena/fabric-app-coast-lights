import { Route, Routes } from 'react-router-dom';

import { AboutPage } from './pages/AboutPage';
import { BuoysPage } from './pages/BuoysPage';
import { ChartRoomPage } from './pages/ChartRoomPage';
import { HomePage } from './pages/HomePage';
import { KeepersChestPage } from './pages/KeepersChestPage';
import { LampRoomPage } from './pages/LampRoomPage';

export function App() {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/lamp-room" element={<LampRoomPage />} />
      <Route path="/buoys" element={<BuoysPage />} />
      <Route path="/chest" element={<KeepersChestPage />} />
      <Route path="/chart-room" element={<ChartRoomPage />} />
      <Route path="/about" element={<AboutPage />} />
    </Routes>
  );
}
