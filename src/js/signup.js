let otpSent = false; // track step

const emailExists = document.getElementById("emailExists");


const invalidOTP = document.getElementById("invalidOTP");

const somethingWrong = document.getElementById("somethingWrong");

function showSpinner() {
    // prevent duplicate spinner
    if (document.getElementById('spinnerContainer')) return;

    const spinnerContainer = document.createElement('div');
    spinnerContainer.id = 'spinnerContainer';
    spinnerContainer.className = 'fixed inset-0 flex items-center justify-center bg-black bg-opacity-50 z-50';

    spinnerContainer.innerHTML = `
        <div role="status">
      <svg aria-hidden="true" class="inline w-8 h-8 text-gray-200 animate-spin dark:text-gray-600 fill-purple-600" viewBox="0 0 100 101" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M100 50.5908C100 78.2051 77.6142 100.591 50 100.591C22.3858 100.591 0 78.2051 0 50.5908C0 22.9766 22.3858 0.59082 50 0.59082C77.6142 0.59082 100 22.9766 100 50.5908ZM9.08144 50.5908C9.08144 73.1895 27.4013 91.5094 50 91.5094C72.5987 91.5094 90.9186 73.1895 90.9186 50.5908C90.9186 27.9921 72.5987 9.67226 50 9.67226C27.4013 9.67226 9.08144 27.9921 9.08144 50.5908Z" fill="currentColor"/>
        <path d="M93.9676 39.0409C96.393 38.4038 97.8624 35.9116 97.0079 33.5539C95.2932 28.8227 92.871 24.3692 89.8167 20.348C85.8452 15.1192 80.8826 10.7238 75.2124 7.41289C69.5422 4.10194 63.2754 1.94025 56.7698 1.05124C51.7666 0.367541 46.6976 0.446843 41.7345 1.27873C39.2613 1.69328 37.813 4.19778 38.4501 6.62326C39.0873 9.04874 41.5694 10.4717 44.0505 10.1071C47.8511 9.54855 51.7191 9.52689 55.5402 10.0491C60.8642 10.7766 65.9928 12.5457 70.6331 15.2552C75.2735 17.9648 79.3347 21.5619 82.5849 25.841C84.9175 28.9121 86.7997 32.2913 88.1811 35.8758C89.083 38.2158 91.5421 39.6781 93.9676 39.0409Z" fill="currentFill"/>
      </svg>
      <span class="sr-only">Loading...</span>
    </div>
    `;

    document.body.appendChild(spinnerContainer);
}

function hideSpinner() {
    const spinner = document.getElementById('spinnerContainer');
    if (spinner) spinner.remove();
}

document.getElementById('email').addEventListener('input', async function (e) {

    emailExists.classList.add("hidden");

})


document.getElementById('verification').addEventListener('input', async function (e) {

    invalidOTP.classList.add("hidden");

})

document.getElementById('signupForm').addEventListener('submit', async function (e) {
    e.preventDefault();

    const emailEl = document.getElementById('email');
    const passwordEl = document.getElementById('password');
    const otpEl = document.getElementById('verification');

    const email = emailEl.value;
    const password = passwordEl.value;
    const otp = otpEl.value;

    if (!otpSent) {
        if (password.length < 6) {
            alert("Password must be at least 6 characters long.");
            return;
        }

        try {
            showSpinner(); // 🔥 START LOADING

            const res = await fetch('/send-otp', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email })
            });

            const data = await res.json();

            hideSpinner(); // ✅ STOP LOADING

            if (!data.success) {


                if (data.message == "Email already exists") {

                    emailExists.classList.remove('hidden');

                }
                else {
                    somethingWrong.classList.remove('hidden');
                }

                return;
            }

            document.getElementById('verificationField').classList.remove('hidden');
            emailEl.disabled = true;
            otpSent = true;

            // alert("OTP sent to your email");

        } catch (err) {
            hideSpinner(); // ❗ ALWAYS stop spinner on error
            console.error(err);
            somethingWrong.classList.remove('hidden');
        }



    } else {
        if (!otp || otp.length !== 6) {
            invalidOTP.classList.remove('hidden');
            return;
        }

        try {
            showSpinner(); // 🔥 START LOADING

            const res = await fetch('/verify-otp', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email, password, otp })
            });

            const data = await res.json();

            hideSpinner(); // ✅ STOP LOADING

            if (!data.success) {
                if (data.message == "Invalid or expired OTP") {
                    invalidOTP.classList.remove('hidden');
                }
                else {
                    somethingWrong.classList.remove('hidden');
                }


                return;
            }

            // alert("Account created successfully 🎉");

            window.location.href = "/login";

        } catch (err) {
            hideSpinner(); // ❗ IMPORTANT
            console.error(err);
            somethingWrong.classList.remove('hidden');
        }

    }

    setTimeout(() => {
        somethingWrong.classList.add("hidden");
    }, 3500);



});

function googleSignUp() {
    window.location.href = "/auth/google";
}