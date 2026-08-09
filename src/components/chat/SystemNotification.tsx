import { motion } from 'framer-motion';
import { MessageCircleQuestion, Heart, Calendar, Award } from 'lucide-react';

type NotificationType = 'question' | 'milestone' | 'anniversary' | 'general';

interface SystemNotificationProps {
  type: NotificationType;
  message: string;
  timestamp?: Date;
}

const iconMap = {
  question: MessageCircleQuestion,
  milestone: Award,
  anniversary: Calendar,
  general: Heart,
};

const colorMap = {
  question: 'text-purple-400 bg-purple-500/10',
  milestone: 'text-yellow-400 bg-yellow-500/10',
  anniversary: 'text-pink-400 bg-pink-500/10',
  general: 'text-primary bg-primary/10',
};

export function SystemNotification({ type, message, timestamp }: SystemNotificationProps) {
  const Icon = iconMap[type];
  const colors = colorMap[type];
  
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex justify-center my-3"
    >
      <div className={`flex items-center gap-2 px-4 py-2 rounded-full ${colors} text-xs font-medium backdrop-blur-sm`}>
        <Icon className="h-3.5 w-3.5" />
        <span>{message}</span>
      </div>
    </motion.div>
  );
}
