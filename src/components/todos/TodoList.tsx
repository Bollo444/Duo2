import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useTodoLists, useTodoItems } from '@/hooks/useTodos';
import { celebrate } from '@/lib/celebrate';
import { TodoItem } from './TodoItem';
import { TodoInput } from './TodoInput';
import { TodoListSelector } from './TodoListSelector';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Plus, CheckCircle2, Loader2, ListTodo, Sparkles } from 'lucide-react';

export function TodoList() {
  const { lists, listsLoading, createList } = useTodoLists();
  const [selectedListId, setSelectedListId] = useState<string | null>(null);
  const { items, itemsLoading, addItem, toggleItem, deleteItem, progress, completedCount, totalCount } = useTodoItems(
    selectedListId || lists[0]?.id || null
  );

  // Auto-select first list
  const activeListId = selectedListId || lists[0]?.id || null;
  const activeList = lists.find((l) => l.id === activeListId);

  // Fire a confetti burst when a list reaches 100% completion (live transition
  // only - loading an already-complete list, or items hydrating from the DB,
  // doesn't celebrate). The seenItemsRef marks the first time items appear, so
  // only a completion observed after a previously-seen list state fires.
  const isComplete = totalCount > 0 && completedCount === totalCount;
  const prevCompleteRef = useRef<boolean | null>(null);
  const seenItemsRef = useRef(false);
  useEffect(() => {
    const prev = prevCompleteRef.current;
    if (prev === false && isComplete && seenItemsRef.current) {
      celebrate();
    }
    if (totalCount > 0) seenItemsRef.current = true;
    prevCompleteRef.current = isComplete;
  }, [isComplete, totalCount]);

  if (listsLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (lists.length === 0) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex flex-col items-center justify-center h-64 text-center p-6"
      >
        <motion.div
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          transition={{ delay: 0.2, type: 'spring' }}
        >
          <ListTodo className="h-16 w-16 text-primary/30 mb-4" />
        </motion.div>
        <h3 className="text-lg font-semibold text-foreground mb-2">No Lists Yet</h3>
        <p className="text-muted-foreground mb-4 max-w-sm">
          Create your first shared to-do list to start organizing tasks together.
        </p>
        <Button
          onClick={() => createList.mutate({ name: 'Shared Tasks', icon: '✨' })}
          disabled={createList.isPending}
          className="gradient-romantic"
        >
          {createList.isPending ? (
            <Loader2 className="h-4 w-4 animate-spin mr-2" />
          ) : (
            <Plus className="h-4 w-4 mr-2" />
          )}
          Create First List
        </Button>
      </motion.div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      {/* List Selector */}
      <TodoListSelector
        lists={lists}
        selectedListId={activeListId}
        onSelectList={setSelectedListId}
        onCreateList={(name, icon) => createList.mutate({ name, icon })}
      />

      {/* Progress Bar */}
      {totalCount > 0 && (
        <motion.div
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          className="px-4 py-3 border-b border-border"
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm text-muted-foreground">Progress</span>
            <span className="text-sm font-medium text-foreground">
              {completedCount}/{totalCount} completed
            </span>
          </div>
          <Progress value={progress} className="h-2" />
        </motion.div>
      )}

      {/* Todo Items */}
      <div className="flex-1 overflow-y-auto p-4 space-y-2">
        {itemsLoading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
          </div>
        ) : items.length === 0 ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="text-center py-8"
          >
            <CheckCircle2 className="h-12 w-12 mx-auto text-muted-foreground/30 mb-3" />
            <p className="text-muted-foreground">No items in this list</p>
            <p className="text-sm text-muted-foreground/60">Add your first task below</p>
          </motion.div>
        ) : (
          <AnimatePresence mode="popLayout">
            {items.map((item) => (
              <TodoItem
                key={item.id}
                item={item}
                onToggle={(isCompleted) => toggleItem.mutate({ itemId: item.id, isCompleted })}
                onDelete={() => deleteItem.mutate(item.id)}
              />
            ))}
          </AnimatePresence>
        )}

        {/* Completion Celebration */}
        <AnimatePresence>
          {totalCount > 0 && completedCount === totalCount && (
            <motion.div
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.8 }}
              className="flex flex-col items-center py-6"
            >
              <motion.div
                animate={{ rotate: [0, 10, -10, 10, 0], scale: [1, 1.1, 1] }}
                transition={{ duration: 0.5 }}
              >
                <Sparkles className="h-10 w-10 text-yellow-500 mb-2" />
              </motion.div>
              <p className="text-foreground font-medium">All done! 🎉</p>
              <p className="text-sm text-muted-foreground">You two are amazing!</p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Add Item Input */}
      <TodoInput onAdd={(content) => addItem.mutate({ content })} isAdding={addItem.isPending} />
    </div>
  );
}
