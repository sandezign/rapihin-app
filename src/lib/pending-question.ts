/**
 * A question typed in the search pill, handed to the assistant page. Kept in
 * memory so it never appears in an address or in storage.
 */
let pending = "";

export const askLater = (question: string) => {
  pending = question;
};

export const takeQuestion = () => {
  const question = pending;
  pending = "";
  return question;
};
