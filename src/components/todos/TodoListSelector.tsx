import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { Plus, ChevronDown } from 'lucide-react';

interface TodoList {
  id: string;
  name: string;
  icon: string;
  color: string;
}

interface TodoListSelectorProps {
  lists: TodoList[];
  selectedListId: string | null;
  onSelectList: (listId: string) => void;
  onCreateList: (name: string, icon: string) => void;
}

const ICONS = ['📝', '🛒', '🏠', '💼', '✈️', '🎯', '💪', '📚', '🎁', '❤️'];

export function TodoListSelector({ lists, selectedListId, onSelectList, onCreateList }: TodoListSelectorProps) {
  const [isCreating, setIsCreating] = useState(false);
  const [newListName, setNewListName] = useState('');
  const [selectedIcon, setSelectedIcon] = useState('📝');

  const selectedList = lists.find((l) => l.id === selectedListId) || lists[0];

  const handleCreate = () => {
    if (!newListName.trim()) return;
    onCreateList(newListName.trim(), selectedIcon);
    setNewListName('');
    setSelectedIcon('📝');
    setIsCreating(false);
  };

  return (
    <div className="px-4 py-3 border-b border-border">
      <div className="flex items-center justify-between">
        <Popover>
          <PopoverTrigger asChild>
            <Button variant="ghost" className="flex items-center gap-2 text-lg font-semibold">
              <span>{selectedList?.icon}</span>
              <span>{selectedList?.name}</span>
              <ChevronDown className="h-4 w-4 text-muted-foreground" />
            </Button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-64 p-2">
            <div className="space-y-1">
              {lists.map((list) => (
                <motion.button
                  key={list.id}
                  onClick={() => onSelectList(list.id)}
                  whileHover={{ x: 4 }}
                  className={`w-full flex items-center gap-2 p-2 rounded-lg text-left transition-colors ${
                    list.id === selectedListId
                      ? 'bg-primary/10 text-primary'
                      : 'hover:bg-secondary'
                  }`}
                >
                  <span>{list.icon}</span>
                  <span className="text-sm font-medium">{list.name}</span>
                </motion.button>
              ))}

              {/* Create New List */}
              <AnimatePresence>
                {isCreating ? (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    className="pt-2 border-t border-border mt-2"
                  >
                    <div className="flex gap-2 mb-2 flex-wrap">
                      {ICONS.map((icon) => (
                        <motion.button
                          key={icon}
                          onClick={() => setSelectedIcon(icon)}
                          whileHover={{ scale: 1.2 }}
                          whileTap={{ scale: 0.9 }}
                          className={`text-lg p-1 rounded ${
                            selectedIcon === icon ? 'bg-primary/20' : 'hover:bg-secondary'
                          }`}
                        >
                          {icon}
                        </motion.button>
                      ))}
                    </div>
                    <div className="flex gap-2">
                      <Input
                        value={newListName}
                        onChange={(e) => setNewListName(e.target.value)}
                        placeholder="List name"
                        className="flex-1 h-9"
                        autoFocus
                        onKeyDown={(e) => e.key === 'Enter' && handleCreate()}
                      />
                      <Button size="sm" onClick={handleCreate} disabled={!newListName.trim()}>
                        Add
                      </Button>
                    </div>
                  </motion.div>
                ) : (
                  <motion.button
                    onClick={() => setIsCreating(true)}
                    whileHover={{ x: 4 }}
                    className="w-full flex items-center gap-2 p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
                  >
                    <Plus className="h-4 w-4" />
                    <span className="text-sm">Create new list</span>
                  </motion.button>
                )}
              </AnimatePresence>
            </div>
          </PopoverContent>
        </Popover>
      </div>
    </div>
  );
}
