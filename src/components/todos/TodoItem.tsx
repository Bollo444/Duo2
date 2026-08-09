import { motion } from 'framer-motion';
import { format } from 'date-fns';
import { Checkbox } from '@/components/ui/checkbox';
import { Button } from '@/components/ui/button';
import { Trash2, Calendar } from 'lucide-react';

interface TodoItemData {
  id: string;
  content: string;
  is_completed: boolean;
  completed_by: string | null;
  completed_at: string | null;
  due_date: string | null;
  priority: number;
}

interface TodoItemProps {
  item: TodoItemData;
  onToggle: (isCompleted: boolean) => void;
  onDelete: () => void;
}

export function TodoItem({ item, onToggle, onDelete }: TodoItemProps) {
  return (
    <motion.div
      layout
      initial={{ opacity: 0, x: -20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 20, height: 0, marginBottom: 0 }}
      transition={{ type: 'spring', stiffness: 500, damping: 40 }}
      className={`group flex items-start gap-3 p-3 rounded-xl border transition-colors ${
        item.is_completed
          ? 'bg-secondary/30 border-border/50'
          : 'bg-card border-border hover:border-primary/30'
      }`}
    >
      {/* Checkbox */}
      <motion.div
        whileHover={{ scale: 1.1 }}
        whileTap={{ scale: 0.9 }}
        className="mt-0.5"
      >
        <Checkbox
          checked={item.is_completed}
          onCheckedChange={(checked) => onToggle(checked as boolean)}
          className="h-5 w-5 rounded-full"
        />
      </motion.div>

      {/* Content */}
      <div className="flex-1 min-w-0">
        <motion.p
          animate={{
            opacity: item.is_completed ? 0.5 : 1,
          }}
          className={`text-sm text-foreground break-words [overflow-wrap:anywhere] ${
            item.is_completed ? 'line-through' : ''
          }`}
        >
          {item.content}
        </motion.p>

        {/* Due Date */}
        {item.due_date && (
          <div className="flex items-center gap-1 mt-1">
            <Calendar className="h-3 w-3 text-muted-foreground" />
            <span className="text-xs text-muted-foreground">
              {format(new Date(item.due_date), 'MMM d')}
            </span>
          </div>
        )}

        {/* Completed info */}
        {item.is_completed && item.completed_at && (
          <p className="text-xs text-muted-foreground mt-1">
            Completed {format(new Date(item.completed_at), 'MMM d, h:mm a')}
          </p>
        )}
      </div>

      {/* Delete Button */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        className="opacity-0 group-hover:opacity-100 transition-opacity"
      >
        <Button
          variant="ghost"
          size="icon"
          onClick={onDelete}
          className="h-8 w-8 text-muted-foreground hover:text-destructive"
        >
          <Trash2 className="h-4 w-4" />
        </Button>
      </motion.div>
    </motion.div>
  );
}
