import { motion } from 'framer-motion';

interface QuestionAnswerNotificationProps {
  username: string;
  questionNumber: number;
  onTap?: () => void;
}

export function QuestionAnswerNotification({ 
  username, 
  questionNumber,
  onTap 
}: QuestionAnswerNotificationProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 5 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex justify-center my-2"
    >
      <motion.button
        onClick={onTap}
        className="text-xs text-muted-foreground/60 italic hover:text-muted-foreground transition-colors"
        whileHover={{ scale: 1.02 }}
      >
        {username} answered question {questionNumber} 💭
      </motion.button>
    </motion.div>
  );
}
