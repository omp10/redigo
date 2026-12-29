import { useEffect, useState } from 'react';
import { userService } from '../../services/userService';
import { formatOvertimeRate } from '../../../../shared/utils/rentalTimer';

// Returns the current late-return rate as text, or '' until it is known.
export const useRentalOvertimeText = () => {
  const [text, setText] = useState('');

  useEffect(() => {
    let mounted = true;
    userService
      .getRentalOvertime()
      .then((response) => {
        const overtime = response?.data?.data || response?.data || response || {};
        if (mounted && Number(overtime.amount) > 0) setText(formatOvertimeRate(overtime));
      })
      .catch(() => {
        // The rate is shown again on the running rental.
      });
    return () => {
      mounted = false;
    };
  }, []);

  return text;
};
