// Стиль «Плоский» (наука и космос): чистые плоские формы, сочные цвета, двухтоновая светотень,
// мягкое свечение градиентами (без фильтров — быстро рисуется), пружинные появления, параллакс звёзд
// и непрерывная камера по «миру». Модули: core — палитра, время, сцена и камера; bodies — звёзды, планеты,
// чёрная дыра; small — астероид, комета, орбита, путь, ракета, спутник; fx — волны, удар, луч, свечение;
// labels — надписи; camera — look / fit / hold, орбиты и пути, cue (момент слова диктора); ground — поверхность Земли
// (Land, горы, вулкан, город, море, цунами, погода); astronaut — космонавт; hero — герой ниши hero (человечек в худи, люди вокруг). Пробный ролик — src/demos/FlatPilot.tsx, проверка всех частей — src/demos/FlatCheck.tsx.
export * from "./core";
export * from "./bodies";
export * from "./small";
export * from "./fx";
export * from "./labels";
export * from "./camera";
export * from "./intro";
export * from "./ground";
export * from "./water";
export * from "./astronaut";
export * from "./morph";
export * from "./private"; // личная ниша hero: герой, наборы, надписи, 3D (у коллег — заглушка)
