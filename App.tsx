import React, { useState } from 'react';
import { 
  addWeeks, 
  subWeeks, 
  setHours, 
  setMinutes, 
  format,
  differenceInMinutes,
  addMinutes
} from 'date-fns';
import { 
  Calendar, 
  ChevronLeft, 
  ChevronRight, 
  Settings, 
  Printer, 
  BookOpen
} from 'lucide-react';
import { WeekCalendar } from './components/WeekCalendar';
import { Modal } from './components/ui/Modal';
import { BookingForm } from './components/BookingForm';
import { ClassroomManager } from './components/ClassroomManager';
import { Booking, Classroom, BookingType } from './types';
import { generateRecurringBookings, isOverlap, formatMonthYear } from './utils/dateUtils';

// Dummy Initial Data
const INITIAL_CLASSROOMS: Classroom[] = [
  { id: '1', name: 'Lab 101' },
  { id: '2', name: 'Lecture Hall A' },
  { id: '3', name: 'Music Room' },
];

const App: React.FC = () => {
  // --- State ---
  const [currentDate, setCurrentDate] = useState(new Date());
  const [classrooms, setClassrooms] = useState<Classroom[]>(INITIAL_CLASSROOMS);
  const [selectedClassroomId, setSelectedClassroomId] = useState<string>(INITIAL_CLASSROOMS[0].id);
  const [bookings, setBookings] = useState<Booking[]>([]);
  
  // Modals
  const [isClassroomModalOpen, setIsClassroomModalOpen] = useState(false);
  const [isBookingModalOpen, setIsBookingModalOpen] = useState(false);
  
  // Booking Form State
  const [editingBooking, setEditingBooking] = useState<Booking | undefined>(undefined);
  const [newBookingParams, setNewBookingParams] = useState<{ date: Date, time: Date } | undefined>(undefined);
  const [isOverlapWarning, setIsOverlapWarning] = useState(false);

  // Derived
  const selectedClassroom = classrooms.find(c => c.id === selectedClassroomId);

  // --- Handlers ---

  const handlePrevWeek = () => setCurrentDate(subWeeks(currentDate, 1));
  const handleNextWeek = () => setCurrentDate(addWeeks(currentDate, 1));
  const handleJumpToday = () => setCurrentDate(new Date());
  
  const handleDatePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.value) {
      setCurrentDate(new Date(e.target.value));
    }
  };

  const handlePrint = () => {
    window.print();
  };

  // --- CRUD Classroom ---
  const handleAddClassroom = (c: Classroom) => {
    setClassrooms([...classrooms, c]);
    if (classrooms.length === 0) setSelectedClassroomId(c.id);
  };
  const handleUpdateClassroom = (c: Classroom) => {
    setClassrooms(classrooms.map(item => item.id === c.id ? c : item));
  };
  const handleDeleteClassroom = (id: string) => {
    // Confirmation handled in ClassroomManager now, or explicitly here
    const remaining = classrooms.filter(c => c.id !== id);
    setClassrooms(remaining);
    setBookings(bookings.filter(b => b.classroomId !== id));
    
    if (selectedClassroomId === id) {
      setSelectedClassroomId(remaining.length > 0 ? remaining[0].id : '');
    }
  };

  // --- Booking Interaction ---
  const handleSlotClick = (date: Date, hour: number) => {
    setEditingBooking(undefined);
    setNewBookingParams({
      date,
      time: setMinutes(setHours(date, hour), 0)
    });
    setIsBookingModalOpen(true);
  };

  const handleBookingClick = (booking: Booking) => {
    setEditingBooking(booking);
    setNewBookingParams(undefined);
    setIsBookingModalOpen(true);
  };

  // New: Handle Drag and Drop Move
  const handleBookingMove = (bookingId: string, newStartTime: Date) => {
    const booking = bookings.find(b => b.id === bookingId);
    if (!booking) return;

    const durationMinutes = differenceInMinutes(booking.endTime, booking.startTime);
    const newEndTime = addMinutes(newStartTime, durationMinutes);

    // Check for conflicts
    const conflict = isOverlap(newStartTime, newEndTime, booking.classroomId, bookings, booking.id);
    
    if (conflict) {
      alert("Cannot move booking here: Overlaps with existing booking.");
      return;
    }

    setBookings(prev => prev.map(b => b.id === bookingId ? { ...b, startTime: newStartTime, endTime: newEndTime } : b));
  };

  const checkConflictInApp = (start: Date, end: Date, excludeId?: string) => {
    if (!selectedClassroom) return false;
    return isOverlap(start, end, selectedClassroomId, bookings, excludeId);
  };

  const handleSaveBooking = (data: Partial<Booking>, recurrenceEnd?: Date) => {
    const baseBooking: Omit<Booking, 'id'> = {
      title: data.title!,
      description: data.description,
      organizer: data.organizer!,
      startTime: data.startTime!,
      endTime: data.endTime!,
      classroomId: selectedClassroomId,
      type: data.type!,
      color: data.color!,
      seriesId: data.seriesId, 
    };

    let newBookingsToAdd: Booking[] = [];

    // If recurring and end date provided, generate new instances
    if (data.type !== BookingType.ONE_TIME && recurrenceEnd) {
       newBookingsToAdd = generateRecurringBookings(baseBooking, recurrenceEnd, data.type!);
    } else {
       newBookingsToAdd = [{
         ...baseBooking,
         id: editingBooking?.id || crypto.randomUUID(),
         // Ensure we don't accidentally keep a seriesId if switching to one-time
         seriesId: data.type === BookingType.ONE_TIME ? undefined : editingBooking?.seriesId,
       }];
    }

    if (editingBooking) {
        if (newBookingsToAdd.length > 1) {
          // If we edited a booking and it resulted in multiple bookings (e.g. converted to series)
          // We replace the edited one with the first new one, and add the rest
          // Note: This logic assumes we are "starting a new series" from this edit if type changed
          setBookings(prev => {
             const others = prev.filter(b => b.id !== editingBooking.id);
             return [...others, ...newBookingsToAdd];
          });
        } else {
           // Simple update of one booking
           setBookings(prev => prev.map(b => b.id === editingBooking.id ? newBookingsToAdd[0] : b));
        }
    } else {
        setBookings(prev => [...prev, ...newBookingsToAdd]);
    }

    setIsBookingModalOpen(false);
  };

  const handleDeleteBooking = (id: string, deleteSeries: boolean) => {
    if (deleteSeries) {
      const booking = bookings.find(b => b.id === id);
      if (booking && booking.seriesId) {
        setBookings(prev => prev.filter(b => b.seriesId !== booking.seriesId));
      }
    } else {
      setBookings(prev => prev.filter(b => b.id !== id));
    }
    setIsBookingModalOpen(false);
  };

  return (
    <div className="flex flex-col h-full bg-neu-base text-slate-700 font-sans">
      {/* --- Top Navigation Bar --- */}
      <header className="bg-neu-base z-30 px-8 py-4 flex items-center justify-between no-print h-20 shrink-0 shadow-sm relative">
        <div className="flex items-center gap-8">
          <div className="flex items-center gap-3 text-gray-700">
            <div className="p-2 bg-neu-base rounded-xl shadow-neu">
               <BookOpen size={24} className="text-primary-600" />
            </div>
            <h1 className="text-2xl font-bold tracking-tight hidden md:block text-gray-800">Classroom Booking</h1>
          </div>

          <div className="h-10 w-px bg-gray-300/50 hidden md:block shadow-[1px_0_0_#fff]"></div>

          <div className="flex items-center gap-4">
             <button 
                onClick={handlePrevWeek}
                className="w-10 h-10 flex items-center justify-center rounded-xl bg-neu-base shadow-neu text-gray-600 hover:text-primary-600 active:shadow-neu-pressed transition-all"
             >
               <ChevronLeft size={20} />
             </button>
             
             <div className="flex flex-col items-center min-w-[160px] px-4 py-2 bg-neu-base rounded-xl shadow-neu-pressed">
                <span className="text-sm font-bold text-gray-800 uppercase tracking-wide">{formatMonthYear(currentDate)}</span>
                <span className="text-xs text-primary-600 font-medium">Week {format(currentDate, 'w')}</span>
             </div>
             
             <button 
                onClick={handleNextWeek}
                className="w-10 h-10 flex items-center justify-center rounded-xl bg-neu-base shadow-neu text-gray-600 hover:text-primary-600 active:shadow-neu-pressed transition-all"
             >
               <ChevronRight size={20} />
             </button>
             
             <button 
               onClick={handleJumpToday}
               className="ml-4 px-4 py-2 text-xs font-bold uppercase tracking-wider text-gray-600 bg-neu-base rounded-xl shadow-neu hover:text-primary-600 active:shadow-neu-pressed transition-all"
             >
               This Week
             </button>
             
             <div className="relative ml-2">
                <input 
                  type="date" 
                  className="w-10 h-10 opacity-0 absolute inset-0 cursor-pointer z-10"
                  onChange={handleDatePick}
                />
                <button className="w-10 h-10 flex items-center justify-center rounded-xl bg-neu-base shadow-neu text-gray-500 hover:text-primary-600 active:shadow-neu-pressed transition-all" title="Jump to date">
                  <Calendar size={18} />
                </button>
             </div>
          </div>
        </div>

        <div className="flex items-center gap-6">
          <div className="relative">
            <select
              value={selectedClassroomId}
              onChange={(e) => setSelectedClassroomId(e.target.value)}
              className="appearance-none pl-5 pr-10 py-2.5 bg-neu-base rounded-xl shadow-neu-pressed text-sm font-bold text-gray-700 outline-none focus:ring-1 focus:ring-primary-400 min-w-[200px] cursor-pointer"
            >
              {classrooms.length === 0 && <option value="">No Classrooms</option>}
              {classrooms.map(c => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
            <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-gray-500">
                <ChevronLeft size={16} className="-rotate-90" />
            </div>
          </div>

          <button 
            onClick={() => setIsClassroomModalOpen(true)}
            className="w-10 h-10 flex items-center justify-center rounded-xl bg-neu-base shadow-neu text-gray-500 hover:text-gray-800 active:shadow-neu-pressed transition-all"
            title="Manage Classrooms"
          >
            <Settings size={20} />
          </button>

          <button 
            onClick={handlePrint}
            className="flex items-center gap-2 px-5 py-2.5 bg-neu-base text-gray-700 text-sm font-bold rounded-xl shadow-neu hover:text-primary-600 active:shadow-neu-pressed transition-all"
          >
            <Printer size={18} />
            <span className="hidden sm:inline">Print</span>
          </button>
        </div>
      </header>

      {/* --- Print Header (Visible only when printing) --- */}
      <div className="hidden print-only p-6 border-b border-gray-300">
         <h1 className="text-3xl font-bold mb-4">Classroom Booking Schedule</h1>
         <div className="flex justify-between items-end border-t border-gray-200 pt-4">
            <div>
              <p className="text-sm text-gray-500 uppercase">Classroom</p>
              <p className="text-2xl font-bold">{selectedClassroom?.name}</p>
            </div>
            <div className="text-right">
              <p className="text-sm text-gray-500 uppercase">Period</p>
              <p className="text-xl font-semibold">{formatMonthYear(currentDate)}</p>
            </div>
         </div>
      </div>

      {/* --- Main Content --- */}
      <main className="flex-1 overflow-hidden p-6 sm:p-8 print:p-0">
        <WeekCalendar 
          currentDate={currentDate}
          selectedClassroom={selectedClassroom}
          bookings={bookings}
          onSlotClick={handleSlotClick}
          onBookingClick={handleBookingClick}
          onBookingMove={handleBookingMove}
        />
      </main>

      {/* --- Modals --- */}
      <Modal 
        isOpen={isBookingModalOpen} 
        onClose={() => setIsBookingModalOpen(false)}
        title={editingBooking ? "Edit Booking" : "New Booking"}
      >
        <BookingForm
          initialDate={newBookingParams?.date}
          initialStartTime={newBookingParams?.time}
          existingBooking={editingBooking}
          classroomId={selectedClassroomId}
          onSave={handleSaveBooking}
          onDelete={handleDeleteBooking}
          checkConflict={checkConflictInApp}
          isOverlapWarning={isOverlapWarning}
          setIsOverlapWarning={setIsOverlapWarning}
        />
      </Modal>

      <Modal 
        isOpen={isClassroomModalOpen} 
        onClose={() => setIsClassroomModalOpen(false)}
        title="Manage Classrooms"
      >
        <ClassroomManager 
          classrooms={classrooms}
          onAdd={handleAddClassroom}
          onUpdate={handleUpdateClassroom}
          onDelete={handleDeleteClassroom}
        />
      </Modal>
    </div>
  );
};

export default App;
