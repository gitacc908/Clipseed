// Заглушка личной ниши hero «Герой»: в пакете для коллег её нет, заставка ниши ничего не рисует.
import type React from "react";

export const HeroIntro: React.FC<{ title: string; subtitle?: string; dur: number }> = () => null;
