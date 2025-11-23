import React, { useState, useEffect } from 'react';
import { Booking, BookingType } from '../types';
import { format, addMinutes, setHours, setMinutes, addMonths } from 'date-fns';
import { Trash2, AlertTriangle, Save, Calendar, X, Check } from 'lucide-react';

interface BookingFormProps {
  initialDate?: Date;
  initialStartTime?: Date;
  existingBooking?: Booking;
  classroomId: string;
  onSave: (bookingData: Partial<Booking>, recurrenceEnd?: Date) => void;
  onDelete: (id: string, deleteSeries: boolean) => void;
  isOverlapWarning: boolean;
  setIsOverlapWarning: (val: boolean) => void;
  checkConflict: (start: Date, end: Date, excludeId?: string) => boolean;
}

export const BookingForm: React.FC<BookingFormProps> = ({
  initialDate,
  initialStartTime,
  existingBooking,
  classroomId,
  onSave,
  onDelete,
  checkConflict,
}) => {
  // Default states
  const [title, setTitle] = useState(existingBooking?.title || '');
  const [organizer, setOrganizer] = useState(existingBooking?.organizer || '');
  const [bookingType, setBookingType] = useState<BookingType>(existingBooking?.type || BookingType.ONE_TIME);
  const [date, setDate] = useState(format(existingBooking?.startTime || initialDate || new Date(), 'yyyy-MM-dd'));
  
  // Time state handling
  const defaultStart = initialStartTime || setMinutes(setHours(new Date(), 9), 0);
  const [startTime, setStartTime] = useState(format(existingBooking?.startTime || defaultStart, 'HH:mm'));
  const [endTime, setEndTime] = useState(format(existingBooking?.endTime || addMinutes(defaultStart, 60), 'HH:mm'));
  
  // Recurrence end defaults to 4 weeks from now, or based on existing if we had that info stored (we don't explicitly store series end, so we default)
  const [recurrenceEnd, setRecurrenceEnd] = useState(
    format(addMonths(new Date(date), 1), 'yyyy-MM-dd')
  );

  const [error, setError] = useState<string | null>(null);

  // Delete Confirmation State
  const [deleteConfirmType, setDeleteConfirmType] = useState<'single' | 'series' | null>(null);

  // Helper to construct Date objects from state
  const getStartEndDateObjects = () => {
    const s = new Date(`${date}T${startTime}`);
    const e = new Date(`${date}T${endTime}`);
    return { s, e };
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);

    const { s, e } = getStartEndDateObjects();

    if (s >= e) {
      setError("End time must be after start time.");
      return;
    }

    // Basic conflict check for initial instance
    const hasConflict = checkConflict(s, e, existingBooking?.id);

    if (hasConflict) {
      setError("Warning: This time slot overlaps with an existing booking.");
      return; 
    }

    const recurrenceEndDate = bookingType !== BookingType.ONE_TIME 
      ? new Date(recurrenceEnd) 
      : undefined;

    if (recurrenceEndDate && recurrenceEndDate <= s) {
        setError("Recurrence end date must be after the start date.");
        return;
    }

    onSave({
      title,
      organizer,
      type: bookingType,
      startTime: s,
      endTime: e,
      classroomId,
      color: existingBooking?.color || getRandomColor(),
    }, recurrenceEndDate);
  };

  const handlePreDelete = (type: 'single' | 'series') => {
    setDeleteConfirmType(type);
  };

  const cancelDelete = () => {
    setDeleteConfirmType(null);
  };

  const confirmDelete = () => {
    if (existingBooking && deleteConfirmType) {
      onDelete(existingBooking.id, deleteConfirmType === 'series');
    }
  };

  // Conflict check effect for real-time feedback
  useEffect(() => {
    const { s, e } = getStartEndDateObjects();
    if (s < e) {
       const conflict = checkConflict(s, e, existingBooking?.id);
       if (conflict) setError("This slot is already booked!");
       else setError(null);
    }
  }, [date, startTime, endTime, checkConflict, existingBooking]);

  const inputClass = "w-full px-4 py-2.5 bg-neu-base rounded-xl shadow-neu-pressed outline-none focus:ring-1 focus:ring-primary-400 text-sm transition-all";
  const labelClass = "block text-xs font-bold text-gray-500 mb-1.5 uppercase tracking-wide";

  return (
    <div className="space-y-6">
      {error && (
        <div className="bg-red-50 text-red-700 px-4 py-3 rounded-xl shadow-neu-pressed flex items-start gap-2 text-sm border-l-4 border-red-500">
          <AlertTriangle size={18} className="shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <div>
        <label className={labelClass}>Event Title</label>
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className={inputClass}
          placeholder="e.g. Math 101"
          required
        />
      </div>

      <div>
        <label className={labelClass}>Organizer / Teacher</label>
        <input
          type="text"
          value={organizer}
          onChange={(e) => setOrganizer(e.target.value)}
          className={inputClass}
          placeholder="e.g. Mr. Smith"
        />
      </div>

      <div className="grid grid-cols-2 gap-6">
        <div>
          <label className={labelClass}>Date</label>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className={inputClass}
            required
          />
        </div>
        <div>
          <label className={labelClass}>Type</label>
          <select
            value={bookingType}
            onChange={(e) => setBookingType(e.target.value as BookingType)}
            className={`${inputClass} appearance-none`}
            // Allow changing type for existing bookings now
          >
            <option value={BookingType.ONE_TIME}>One-time</option>
            <option value={BookingType.RECURRING_WEEKLY}>Weekly (Same Day)</option>
            <option value={BookingType.RECURRING_WEEKDAY}>Mon-Fri (Weekday)</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-6">
        <div>
          <label className={labelClass}>Start Time</label>
          <input
            type="time"
            value={startTime}
            onChange={(e) => setStartTime(e.target.value)}
            className={inputClass}
            required
          />
        </div>
        <div>
          <label className={labelClass}>End Time</label>
          <input
            type="time"
            value={endTime}
            onChange={(e) => setEndTime(e.target.value)}
            className={inputClass}
            required
          />
        </div>
      </div>

      {bookingType !== BookingType.ONE_TIME && (
        <div className="p-4 rounded-xl shadow-neu-pressed bg-neu-base/50">
          <div className="flex items-center gap-2 mb-2 text-primary-600">
            <Calendar size={16} />
            <label className="text-xs font-bold uppercase">Recurrence End Date</label>
          </div>
          <input
            type="date"
            value={recurrenceEnd}
            onChange={(e) => setRecurrenceEnd(e.target.value)}
            className={inputClass}
            min={date}
            required
          />
          <p className="text-xs text-gray-500 mt-2 ml-1">
            {bookingType === BookingType.RECURRING_WEEKLY 
              ? "Repeats every week on this day." 
              : "Repeats Monday through Friday."}
          </p>
        </div>
      )}

      <div className="flex flex-col gap-4 pt-6 border-t border-gray-200/50">
        
        {/* Confirmation Area */}
        {deleteConfirmType ? (
           <div className="p-4 bg-red-50 rounded-xl border border-red-100 flex flex-col sm:flex-row items-center justify-between gap-4 animate-in fade-in slide-in-from-top-2">
              <div className="flex items-center gap-3 text-red-700">
                <AlertTriangle size={20} />
                <span className="font-bold text-sm">
                  {deleteConfirmType === 'series' 
                    ? "Delete the entire recurring series?" 
                    : "Delete this specific booking?"}
                </span>
              </div>
              <div className="flex gap-2 w-full sm:w-auto">
                 <button
                    type="button"
                    onClick={cancelDelete}
                    className="flex-1 sm:flex-none px-4 py-2 bg-white border border-gray-200 text-gray-600 font-bold text-xs uppercase rounded-lg shadow-sm hover:bg-gray-50 transition-all"
                  >
                    Cancel
                 </button>
                 <button
                    type="button"
                    onClick={confirmDelete}
                    className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 py-2 bg-red-600 text-white font-bold text-xs uppercase rounded-lg shadow-md hover:bg-red-700 active:scale-95 transition-all"
                  >
                    <Check size={14} /> Confirm
                 </button>
              </div>
           </div>
        ) : (
          <div className="flex gap-4">
            {existingBooking && (
              <div className="flex gap-3 mr-auto">
                 {existingBooking.seriesId ? (
                    <>
                      <button
                        type="button"
                        onClick={() => handlePreDelete('single')}
                        className="px-4 py-2 text-red-600 rounded-xl shadow-neu hover:text-red-700 active:shadow-neu-pressed active:scale-95 text-xs font-bold uppercase transition-all"
                      >
                       Delete This
                      </button>
                      <button
                        type="button"
                        onClick={() => handlePreDelete('series')}
                        className="px-4 py-2 text-red-600 rounded-xl shadow-neu hover:text-red-700 active:shadow-neu-pressed active:scale-95 text-xs font-bold uppercase transition-all"
                      >
                       Delete Series
                      </button>
                    </>
                 ) : (
                    <button
                      type="button"
                      onClick={() => handlePreDelete('single')}
                      className="flex items-center gap-2 px-4 py-2 text-red-600 rounded-xl shadow-neu hover:text-red-700 active:shadow-neu-pressed active:scale-95 text-xs font-bold uppercase transition-all"
                    >
                      <Trash2 size={14} /> Delete
                    </button>
                 )}
              </div>
            )}
            
            <button
              type="button"
              onClick={handleSubmit}
              disabled={!!error}
              className={`ml-auto flex items-center gap-2 px-6 py-3 rounded-xl shadow-neu font-bold text-sm tracking-wide transition-all active:scale-95 active:shadow-neu-pressed
                ${error 
                  ? 'text-gray-400 cursor-not-allowed' 
                  : 'text-primary-600 hover:text-primary-700'}
              `}
            >
              <Save size={18} />
              {existingBooking ? 'Update' : 'Create'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

const getRandomColor = () => {
  // Neumorphic friendly colors: pastel backgrounds with slight borders
  const colors = [
    'bg-blue-200/50 border-l-4 border-blue-400 text-blue-900',
    'bg-emerald-200/50 border-l-4 border-emerald-400 text-emerald-900',
    'bg-purple-200/50 border-l-4 border-purple-400 text-purple-900',
    'bg-amber-200/50 border-l-4 border-amber-400 text-amber-900',
    'bg-rose-200/50 border-l-4 border-rose-400 text-rose-900',
    'bg-indigo-200/50 border-l-4 border-indigo-400 text-indigo-900',
    'bg-cyan-200/50 border-l-4 border-cyan-400 text-cyan-900',
  ];
  return colors[Math.floor(Math.random() * colors.length)];
};
