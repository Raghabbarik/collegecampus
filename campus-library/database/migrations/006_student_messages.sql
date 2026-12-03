-- 006_student_messages.sql
-- Stores student requests, help inquiries, and document submissions from Telegram
-- so admins can view them in the Admin Message Box and reply directly via the bot.

CREATE TABLE IF NOT EXISTS public.student_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  telegram_user_id UUID REFERENCES public.telegram_users(id) ON DELETE SET NULL,
  telegram_id BIGINT NOT NULL,
  telegram_chat_id BIGINT NOT NULL,
  sender_name TEXT,
  sender_username TEXT,
  message_type TEXT NOT NULL DEFAULT 'request' CHECK (message_type IN ('request', 'help', 'document_submission')),
  message_text TEXT NOT NULL,
  telegram_file_id TEXT,
  file_name TEXT,
  mime_type TEXT,
  status TEXT NOT NULL DEFAULT 'unread' CHECK (status IN ('unread', 'replied', 'resolved')),
  admin_reply TEXT,
  replied_by UUID REFERENCES public.admins(id) ON DELETE SET NULL,
  replied_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_student_messages_status_created
  ON public.student_messages(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_student_messages_telegram_id
  ON public.student_messages(telegram_id);

DROP TRIGGER IF EXISTS trg_student_messages_updated_at ON public.student_messages;
CREATE TRIGGER trg_student_messages_updated_at
  BEFORE UPDATE ON public.student_messages
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.student_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Active admins manage student_messages" ON public.student_messages;
CREATE POLICY "Active admins manage student_messages"
  ON public.student_messages FOR ALL
  TO authenticated
  USING (public.is_active_admin())
  WITH CHECK (public.is_active_admin());

GRANT ALL PRIVILEGES ON TABLE public.student_messages TO service_role;
