import Checkbox from '@/Components/Default/Checkbox';
import InputError from '@/Components/Default/InputError';
import InputLabel from '@/Components/Default/InputLabel';
import PrimaryButton from '@/Components/Default/PrimaryButton';
import TextInput from '@/Components/Default/TextInput';
import FormItem from '@/Components/TextItem/FormItem';
import RootContext from '@/Contexts/RootContext';
import GuestLayout from '@/Layouts/GuestLayout';
import { Head, Link, useForm } from '@inertiajs/react';
import { Button, Stack } from '@mui/material';
import { FormEventHandler, useContext } from 'react';

export default function Login({
    status,
    canResetPassword,
}: {
    status?: string;
    canResetPassword: boolean;
}) {
    const { data, setData, post, processing, errors, reset } = useForm({
        email: '',
        password: '',
        remember: false as boolean,
    });

    const {SET_ALERT} = useContext(RootContext)

    const submit: FormEventHandler = (e) => {
        e.preventDefault();

        post(route('login'), {
            onError: () => {
                SET_ALERT({open: true, type: "error", message: "入力内容に誤りがあります"})
            },
            onFinish: () => reset('password'),
        });
    };

    return (
        <GuestLayout title="ログイン">
            <Head title="ログイン" />

            {status && (
                <div className="mb-4 text-sm font-medium text-green-600">
                    {status}
                </div>
            )}

            <form onSubmit={submit}>
                <Stack spacing={3} sx={{py: 3}}>
                    <div>
                        {/* <InputLabel htmlFor="email" value="Email" /> */}

                        <FormItem
                            type="email"
                            label="Email"
                            icon={<i className="fa-solid fa-envelope"></i>}
                            value={data.email}
                            onChange={(e) => setData((prev) => ({...prev, email: e.target.value}))}
                        />

                        <InputError message={errors.email} className="mt-2" />
                    </div>

                    <div>
                        {/* <InputLabel htmlFor="password" value="Password" /> */}

                        <FormItem
                            type="password"
                            label="パスワード"
                            icon={<i className="fa-solid fa-key"></i>}
                            value={data.password}
                            onChange={(e) => setData((prev) => ({...prev, password: e.target.value}))}
                        />

                        <InputError message={errors.password} className="mt-2" />
                    </div>

                    <div>
                        <label className="flex items-center">
                            <Checkbox
                                name="remember"
                                checked={data.remember}
                                onChange={(e) =>
                                    setData(
                                        'remember',
                                        (e.target.checked || false) as false,
                                    )
                                }
                            />
                            <span className="ms-2 text-sm text-gray-600">
                                ログインしたままにする
                            </span>
                        </label>
                    </div>
                </Stack>

                <div className="mt-4 flex items-center justify-end">
                    {/* {canResetPassword && (
                        <Link
                            href={route('password.request')}
                            className="rounded-md text-sm text-gray-600 underline hover:text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2"
                        >
                            Forgot your password?
                        </Link>
                    )} */}
                    <Button type="submit" variant="contained" color="secondary" loading={processing}>
                        <i className="fa-solid fa-right-to-bracket mr-2"></i>
                        ログイン
                    </Button>
                </div>
            </form>
        </GuestLayout>
    );
}
