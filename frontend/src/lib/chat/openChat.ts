// Which chat is open on the Messages page right now (null when none). The top
// bar uses it to skip pop-ups for messages you're already looking at.
let openChatId: string | null = null;

export const setOpenChatId = (chatId: string | null) => {
  openChatId = chatId;
};

export const getOpenChatId = () => openChatId;
