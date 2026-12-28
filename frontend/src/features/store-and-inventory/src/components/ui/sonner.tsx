import { toast, ToastContainer, Bounce } from "react-toastify";
import type { ToastContainerProps } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import {deduplicateToasts} from '../../../../../workspace/shared/notifications.js';
deduplicateToasts(toast);

const activeToasts: Array<string | number> = [];

toast.onChange(({ id, status }) => {
	if (status === "added") {
		activeToasts.push(id);

		while (activeToasts.length > 5) {
			const oldest = activeToasts.shift();

			if (oldest !== undefined) {
				toast.dismiss(oldest);
			}
		}
	}

	if (status === "removed") {
		const index = activeToasts.indexOf(id);

		if (index !== -1) {
			activeToasts.splice(index, 1);
		}
	}
});

const Toaster = (props: ToastContainerProps) => {
	return (
		<ToastContainer
			position="top-right"
			stacked
			limit={4}
			autoClose={2000}
			theme="light"
			transition={Bounce}
			newestOnTop
			closeOnClick={true}
			pauseOnHover
			pauseOnFocusLoss
			draggable
			icon={true}
			hideProgressBar={false}
			{...props}
		/>
	);
};

export { Toaster };
