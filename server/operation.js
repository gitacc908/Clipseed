// Общая проверка перед новым действием и после длительного ожидания.
export function throwIfStopped(task = {}) {
  task ??= {};
  if (task.failure) throw task.failure; // первая ошибка параллельной ветки важнее последующей отмены
  if (task.cancelled) throw new Error("Отменено");
  if (task.timedOut) throw new Error("Превышено время выполнения задачи");
}
