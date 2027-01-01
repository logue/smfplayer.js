/**
 * IDから要素を取得する。見つからない場合や型が異なる場合は例外を投げる
 */
export const getElement = <T extends HTMLElement = HTMLElement>(
  id: string,
  type: abstract new () => T = HTMLElement as unknown as abstract new () => T
): T => {
  const element = document.querySelector(`#${id}`);
  if (!(element instanceof type)) {
    throw new TypeError(`#${id} is not found or is not a ${type.name}.`);
  }
  return element;
};

export const getInput = (id: string): HTMLInputElement => getElement(id, HTMLInputElement);

export const getSelect = (id: string): HTMLSelectElement => getElement(id, HTMLSelectElement);
