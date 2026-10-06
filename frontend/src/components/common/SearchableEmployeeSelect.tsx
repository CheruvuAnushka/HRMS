import { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Search, ChevronDown, X } from 'lucide-react';

interface Employee {
  id: string;
  firstName: string;
  lastName: string;
  employeeCode?: string;
}

interface SearchableEmployeeSelectProps {
  employees: Employee[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
}

export default function SearchableEmployeeSelect({
  employees,
  value,
  onChange,
  placeholder = "Select Employee",
  className = "",
  disabled = false
}: SearchableEmployeeSelectProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const dropdownMenuRef = useRef<HTMLDivElement>(null);
  const [rect, setRect] = useState<DOMRect | null>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && dropdownRef.current.contains(event.target as Node)) {
        return;
      }
      if (dropdownMenuRef.current && dropdownMenuRef.current.contains(event.target as Node)) {
        return;
      }
      setIsDropdownOpen(false);
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    if (isDropdownOpen && dropdownRef.current) {
      setRect(dropdownRef.current.getBoundingClientRect());
      
      const handleScroll = (e: Event) => {
        // Don't close if scrolling inside the dropdown menu itself
        if (dropdownMenuRef.current && dropdownMenuRef.current.contains(e.target as Node)) {
          return;
        }
        setIsDropdownOpen(false);
      };
      
      window.addEventListener('scroll', handleScroll, true);
      window.addEventListener('resize', handleScroll);
      return () => {
        window.removeEventListener('scroll', handleScroll, true);
        window.removeEventListener('resize', handleScroll);
      };
    }
  }, [isDropdownOpen]);

  const filteredEmployees = employees.filter(emp => {
    const fullName = `${emp.firstName} ${emp.lastName}`.toLowerCase();
    const query = searchQuery.toLowerCase();
    return fullName.includes(query) || (emp.employeeCode && emp.employeeCode.toLowerCase().includes(query));
  });

  const selectedEmployee = employees.find(emp => emp.id === value);

  return (
    <div ref={dropdownRef} className={`relative ${className}`}>
      <div 
        className={`w-full px-3 py-2 bg-surface border rounded-lg text-sm flex items-center justify-between ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'} ${isDropdownOpen ? 'border-primary-500 ring-2 ring-primary-500' : 'border-border'}`}
        onClick={() => {
          if (!disabled) {
            setIsDropdownOpen(!isDropdownOpen);
            setSearchQuery('');
            if (!isDropdownOpen && dropdownRef.current) {
               setRect(dropdownRef.current.getBoundingClientRect());
            }
          }
        }}
      >
        <span className={selectedEmployee ? 'text-text-primary' : 'text-text-muted'}>
          {selectedEmployee ? `${selectedEmployee.firstName} ${selectedEmployee.lastName} ${selectedEmployee.employeeCode ? `(${selectedEmployee.employeeCode})` : ''}` : placeholder}
        </span>
        <div className="flex items-center">
            {selectedEmployee && !disabled && (
                <button
                type="button"
                onClick={(e) => {
                    e.stopPropagation();
                    onChange('');
                }}
                className="mr-2 text-text-muted hover:text-red-500 transition-colors"
                >
                <X size={14} />
                </button>
            )}
            <ChevronDown size={16} className={`text-text-muted transition-transform ${isDropdownOpen ? 'rotate-180' : ''}`} />
        </div>
      </div>

      {isDropdownOpen && rect && createPortal(
        <div 
          ref={dropdownMenuRef}
          className="fixed z-[9999] bg-surface-light border border-border rounded-lg shadow-xl flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-100"
          style={{
            top: rect.bottom + 4,
            left: rect.left,
            width: rect.width,
            maxHeight: 240
          }}
        >
          <div className="p-2 border-b border-border sticky top-0 bg-surface-light z-10">
            <div className="relative">
              <Search className="absolute left-2.5 top-2.5 text-text-muted" size={16} />
              <input
                type="text"
                className="w-full pl-9 pr-3 py-2 bg-surface border border-border rounded-md text-sm focus:outline-none focus:border-primary-500"
                placeholder="Search by name or code..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onClick={(e) => e.stopPropagation()}
                autoFocus
              />
            </div>
          </div>
          <div className="overflow-y-auto flex-1 p-1">
            {filteredEmployees.length === 0 ? (
              <div className="px-3 py-4 text-center text-sm text-text-muted">
                No employees found
              </div>
            ) : (
              filteredEmployees.map(emp => (
                <div
                  key={emp.id}
                  className={`px-3 py-2 text-sm rounded-md cursor-pointer flex items-center justify-between ${
                    value === emp.id ? 'bg-primary-50 text-primary-700 font-medium' : 'text-text-primary hover:bg-surface-hover'
                  }`}
                  onClick={() => {
                    onChange(emp.id);
                    setIsDropdownOpen(false);
                  }}
                >
                  <span>{emp.firstName} {emp.lastName}</span>
                  {emp.employeeCode && (
                    <span className={`text-xs ${value === emp.id ? 'text-primary-600' : 'text-text-muted'}`}>
                      {emp.employeeCode}
                    </span>
                  )}
                </div>
              ))
            )}
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
