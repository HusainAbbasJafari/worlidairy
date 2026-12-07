// A one-off message to show on the next screen, e.g. "Subscribed" after going back home.
let message = '';

export const flash = {
  set: (text: string) => {
    message = text;
  },
  take: () => {
    const text = message;
    message = '';
    return text;
  },
};
