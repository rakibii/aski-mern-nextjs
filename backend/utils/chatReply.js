import mongoose from "mongoose";
import MessageModel from "../models/Message.js";

/**
 * Loads the message a new message replies to. It must be a message of the
 * same chat that has not been deleted: otherwise any message ID would return
 * that message's text and attachments, from any chat. Returns null when there
 * is no reply, and { invalid: true } when the reply target is not allowed.
 */
export const findReplyTarget = async (replyTo, chatId, MessageRepo = MessageModel) => {
  if (replyTo === undefined || replyTo === null || replyTo === "") return null;
  if (!mongoose.isValidObjectId(replyTo) || !mongoose.isValidObjectId(chatId)) {
    return { invalid: true };
  }
  const target = await MessageRepo.findOne({
    _id: replyTo,
    chat: chatId,
    isDeleted: { $ne: true },
  }).lean();
  return target ? { message: target } : { invalid: true };
};

export default findReplyTarget;
